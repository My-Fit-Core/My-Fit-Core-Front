import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ApiError, createIdempotencyKey } from '@/apis/client';
import { getImageExpiry, getSignedImageUrl } from '@/apis/closet';
import {
  confirmGarmentBatch,
  getGarmentDrafts,
  updateGarmentDraft,
  type DraftAttributes,
  type GarmentDraft,
} from '@/apis/garmentRegistration';
import {
  canSaveDraft,
  draftReviewItem,
  reviewable,
  reviewChanges,
  type DraftReviewItem,
  type GarmentReviewSession,
  type GarmentReviewState,
} from '@/pages/closet/garmentReview';

function requestOptions(session: GarmentReviewSession, signal: AbortSignal) {
  return {
    userId: session.result.userId,
    signal: AbortSignal.any([signal, AbortSignal.timeout(20_000)]),
  };
}

async function readDrafts(session: GarmentReviewSession, signal: AbortSignal) {
  const drafts = await getGarmentDrafts(session.result.batchId, requestOptions(session, signal));
  signal.throwIfAborted();
  return drafts;
}

function errorCode(error: unknown, code: string) {
  return error instanceof ApiError && error.code === code;
}

function retryTime(error: unknown) {
  if (error instanceof ApiError && (error.retryAfter || error.status === 429))
    return Date.now() + (error.retryAfter ?? 2) * 1000;
  return 0;
}

export function garmentReviewError(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 401) return '로그인 정보를 확인하지 못했어요. 다시 로그인해 주세요.';
    if (error.status === 404) return '이 등록 사진의 검출 결과를 찾을 수 없어요.';
    if (error.status === 422)
      return '서버에서 선택한 분류나 두께를 적용하지 못했어요. 분류와 두께를 다시 확인해 주세요.';
    if (error.status === 429) return '요청이 많아요. 잠시 기다린 뒤 다시 시도해 주세요.';
    if (error.code === 'INVALID_BATCH_STATE')
      return '이 사진의 등록 상태가 바뀌었어요. 옷장에서 저장 여부를 확인해 주세요.';
    if (error.code === 'IDEMPOTENCY_CONFLICT')
      return '기존 저장 요청과 일치하지 않아요. 옷장에서 저장 여부를 확인해 주세요.';
    if (error.code === 'INVALID_RESPONSE') return error.message;
  }
  return '서버 연결을 확인한 뒤 다시 시도해 주세요.';
}

function replaceDraft(session: GarmentReviewSession, latest: GarmentDraft) {
  const items = session.getSnapshot().items;
  session.update({
    items: items?.map((item) =>
      item.server.id === latest.id ? { ...item, server: latest } : item,
    ),
    patch: null,
  });
}

function sameAttributes(actual: DraftAttributes, expected: DraftAttributes) {
  return (
    actual.category === expected.category &&
    actual.subcategory === expected.subcategory &&
    actual.warmth === expected.warmth &&
    actual.name === expected.name &&
    actual.note === expected.note
  );
}

async function checkPatch(
  session: GarmentReviewSession,
  patch: NonNullable<GarmentReviewState['patch']>,
  signal: AbortSignal,
) {
  const drafts = await readDrafts(session, signal);
  const { before, body } = patch;
  const latest = drafts.find((draft) => draft.id === before.id && reviewable(draft));
  if (latest) {
    const expected = { ...before.current_attributes, ...body.attributes };
    if (
      latest.status === 'edited' &&
      latest.version === before.version + 1 &&
      sameAttributes(latest.current_attributes, expected)
    ) {
      replaceDraft(session, latest);
      return 'applied';
    }
    if (
      latest.version === before.version &&
      sameAttributes(latest.current_attributes, before.current_attributes)
    ) {
      replaceDraft(session, latest);
      return 'unchanged';
    }
  }
  session.update({ conflict: { latest: drafts }, patch: null, saveError: null });
  return 'conflict';
}

async function checkConflict(session: GarmentReviewSession, signal: AbortSignal) {
  session.update({ conflict: { latest: null }, saveError: null });
  try {
    const latest = await readDrafts(session, signal);
    session.update({ conflict: { latest } });
  } catch (error) {
    if (!signal.aborted) session.update({ saveError: error, retryAt: retryTime(error) });
  }
}

async function sendPatch(
  session: GarmentReviewSession,
  patch: NonNullable<GarmentReviewState['patch']>,
  signal: AbortSignal,
) {
  const { before, body } = patch;
  session.update({ patch });
  let latest: GarmentDraft;
  try {
    latest = await updateGarmentDraft(before.id, body, {
      ...requestOptions(session, signal),
      batchId: session.result.batchId,
    });
  } catch (error) {
    signal.throwIfAborted();
    if (errorCode(error, 'VERSION_CONFLICT')) {
      session.update({ patch: null });
      await checkConflict(session, signal);
      return false;
    }
    if (error instanceof ApiError && error.status >= 400 && error.status < 500) {
      session.update({ patch: null });
      throw error;
    }
    const outcome = await checkPatch(session, patch, signal);
    if (outcome === 'unchanged') throw error;
    return outcome === 'applied';
  }
  signal.throwIfAborted();
  if (
    latest.version === before.version + 1 &&
    sameAttributes(latest.current_attributes, { ...before.current_attributes, ...body.attributes })
  ) {
    replaceDraft(session, latest);
    return true;
  }
  const outcome = await checkPatch(session, patch, signal);
  if (outcome === 'unchanged') throw Error('수정한 옷의 상태를 확인할 수 없어요.');
  return outcome === 'applied';
}

async function sendConfirm(
  session: GarmentReviewSession,
  confirm: NonNullable<GarmentReviewState['confirm']>,
  signal: AbortSignal,
  replay: boolean,
) {
  session.update({ confirm });
  try {
    const result = await confirmGarmentBatch(session.result.batchId, confirm.body, {
      ...requestOptions(session, signal),
      idempotencyKey: confirm.key,
    });
    signal.throwIfAborted();
    session.update({ confirm: null, garmentIds: result.garments.map(({ id }) => id) });
  } catch (error) {
    signal.throwIfAborted();
    if (errorCode(error, 'VERSION_CONFLICT')) {
      // RPC returns the prior success before looking at versions or batch state.
      session.update({ confirm: null });
      await checkConflict(session, signal);
      return;
    }
    if (!replay && error instanceof ApiError && error.status === 422) {
      session.update({ confirm: null });
    }
    throw error;
  }
}

function applyConflict(session: GarmentReviewSession, latest: GarmentDraft[]) {
  const before = session.getSnapshot().items ?? [];
  const items = latest.filter(reviewable).map((draft) => {
    const next = draftReviewItem(draft);
    const previous = before.find(({ server }) => server.id === draft.id);
    if (!previous) return { ...next, excluded: true };
    const original = draftReviewItem(previous.server);
    const classificationChanged =
      previous.classification?.category !== original.classification?.category ||
      previous.classification?.subcategory !== original.classification?.subcategory;
    const edited =
      classificationChanged && previous.classification
        ? { ...next, classification: previous.classification, thickness: previous.thickness }
        : next;
    return {
      ...edited,
      excluded: previous.excluded,
      thickness:
        edited.thickness && previous.thickness && previous.thickness !== original.thickness
          ? previous.thickness
          : edited.thickness,
    };
  });
  session.update({
    items,
    hasClosedDrafts: latest.some((draft) => !reviewable(draft)),
    conflict: null,
    saveError: null,
  });
}

export function useGarmentReview(session: GarmentReviewSession, accountSignal: AbortSignal) {
  const state = useSyncExternalStore(session.subscribe, session.getSnapshot);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const pageRequest = useRef<AbortSignal | null>(null);

  useLayoutEffect(() => {
    const page = new AbortController();
    pageRequest.current = AbortSignal.any([page.signal, accountSignal]);
    return () => {
      page.abort();
      if (session.getSnapshot().saving) session.update({ saving: false });
    };
  }, [accountSignal, session]);

  useEffect(() => {
    const { items, loadError } = session.getSnapshot();
    if (items !== null || loadError) return;
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, accountSignal]);
    void readDrafts(session, signal)
      .then((drafts) =>
        session.update({
          items: drafts.filter(reviewable).map(draftReviewItem),
          hasClosedDrafts: drafts.some((draft) => !reviewable(draft)),
          loadError: null,
        }),
      )
      .catch((error: unknown) => {
        if (!signal.aborted) session.update({ loadError: error, retryAt: retryTime(error) });
      });
    return () => controller.abort();
  }, [accountSignal, loadAttempt, session]);

  useEffect(() => {
    if (!state.retryAt) return;
    const timeout = window.setTimeout(
      () => session.update({ retryAt: 0 }),
      Math.max(0, state.retryAt - Date.now()),
    );
    return () => window.clearTimeout(timeout);
  }, [session, state.retryAt]);

  useEffect(() => {
    if (!state.items || state.saving || state.confirm || state.patch || state.conflict) return;
    const expiry = getImageExpiry(
      state.items
        .filter(
          ({ excluded, server }) =>
            !excluded && Date.parse(server.image?.expires_at ?? '') > state.renewedThrough,
        )
        .map(({ server }) => server.image),
    );
    if (!Number.isFinite(expiry)) return;
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, accountSignal]);
    let timer: number;
    function scheduleRenewal() {
      const delay = expiry - Date.now();
      if (delay <= 0) void renewImages();
      else timer = window.setTimeout(scheduleRenewal, Math.min(delay, 2_147_483_647));
    }

    async function renewImages() {
      const renewedThrough = Date.now();
      function canUpdate() {
        const current = session.getSnapshot();
        return (
          !signal.aborted &&
          !current.saving &&
          !current.confirm &&
          !current.patch &&
          !current.conflict
        );
      }
      try {
        const latest = await readDrafts(session, signal);
        if (!canUpdate()) return;
        let changed = false;
        let imageWarning = false;
        const items = session.getSnapshot().items?.map((item) => {
          if (item.excluded) return item;
          const fresh = latest.find((draft) => draft.id === item.server.id && reviewable(draft));
          if (!fresh || fresh.version !== item.server.version) changed = true;
          const image = fresh?.image ?? null;
          const valid = getSignedImageUrl(image);
          if (!valid && item.server.image) imageWarning = true;
          return { ...item, server: { ...item.server, image: valid ? image : null } };
        });
        session.update({
          items: items ?? null,
          renewedThrough,
          imageWarning,
          conflict: changed ? { latest } : null,
        });
      } catch {
        if (canUpdate()) session.update({ renewedThrough, imageWarning: true });
      }
    }

    scheduleRenewal();
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [
    accountSignal,
    session,
    state.items,
    state.saving,
    state.confirm,
    state.patch,
    state.conflict,
    state.renewedThrough,
  ]);

  function edit(id: string, change: (item: DraftReviewItem) => DraftReviewItem) {
    const { items, saving, confirm, patch, conflict } = session.getSnapshot();
    if (!items || saving || confirm || patch || conflict) return;
    session.update({
      items: items.map((item) => (item.server.id === id && !item.excluded ? change(item) : item)),
    });
  }

  async function resolveConflict() {
    const signal = pageRequest.current;
    const { conflict, saving, retryAt } = session.getSnapshot();
    if (!conflict || saving || retryAt > Date.now() || !signal || signal.aborted) return;
    if (conflict.latest) {
      applyConflict(session, conflict.latest);
      return;
    }
    session.update({ saving: true });
    try {
      await checkConflict(session, signal);
    } finally {
      if (!signal.aborted) session.update({ saving: false });
    }
  }

  async function save() {
    const signal = pageRequest.current;
    const start = session.getSnapshot();
    const selected = start.items?.filter((item) => !item.excluded) ?? [];
    if (
      !signal ||
      signal.aborted ||
      start.saving ||
      start.garmentIds ||
      start.conflict ||
      start.retryAt > Date.now() ||
      (!start.confirm && (!selected.length || !selected.every(canSaveDraft)))
    )
      return;

    session.update({ saving: true, saveError: null });
    try {
      if (start.confirm) {
        await sendConfirm(session, start.confirm, signal, true);
        return;
      }
      if (start.patch && (await checkPatch(session, start.patch, signal)) === 'conflict') return;
      const items = session.getSnapshot().items?.filter((item) => !item.excluded) ?? [];
      for (const item of items) {
        const attributes = reviewChanges(item);
        if (!Object.keys(attributes).length) continue;
        const before = item.server;
        if (
          !(await sendPatch(
            session,
            { before, body: { expected_version: before.version, attributes } },
            signal,
          ))
        )
          return;
      }
      const ready = session.getSnapshot().items?.filter((item) => !item.excluded) ?? [];
      const body = {
        draft_ids: ready.map(({ server }) => server.id),
        draft_versions: Object.fromEntries(ready.map(({ server }) => [server.id, server.version])),
      };
      await sendConfirm(session, { key: createIdempotencyKey(), body }, signal, false);
    } catch (error) {
      if (!signal.aborted) session.update({ saveError: error, retryAt: retryTime(error) });
    } finally {
      if (!signal.aborted) session.update({ saving: false });
    }
  }

  return {
    state,
    edit,
    save,
    resolveConflict,
    dismissError: () => session.update({ saveError: null }),
    retryLoad() {
      if (session.getSnapshot().retryAt > Date.now()) return;
      session.update({ loadError: null });
      setLoadAttempt((attempt) => attempt + 1);
    },
  };
}
