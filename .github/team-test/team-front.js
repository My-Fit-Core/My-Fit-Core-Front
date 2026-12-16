// 두 탭은 같은 앱과 분석 서버를 사용한다. 모션만 바꾼다.
const tabs = document.querySelector('.view-switch');
const panels = document.querySelector('.panels');
const modal = tabs.querySelector('#front-view');
modal.textContent = '앱 테스트 (기본)';
const motion = document.createElement('button');
motion.id = 'motion-view';
motion.textContent = '앱 테스트 (Home)';
motion.setAttribute('aria-pressed', 'false');
modal.after(motion);
const picker = document.createElement('select');
picker.className = 'tester-view-picker';
picker.setAttribute('aria-label', '테스터 화면 선택');
tabs.after(picker);
const buttons = [...tabs.querySelectorAll('button')];
buttons.forEach((b) => picker.add(new Option(b.textContent)));
picker.onchange = () => buttons[picker.selectedIndex].click();
const sync = () => {
  picker.selectedIndex = buttons.findIndex((b) => b.getAttribute('aria-pressed') === 'true');
};
new MutationObserver(sync).observe(tabs, {
  subtree: true,
  attributes: true,
  attributeFilter: ['aria-pressed'],
});

const bar = document.createElement('div');
bar.className = 'compare-tools';
bar.innerHTML = '<button id="gpu-times" aria-haspopup="dialog">시간 비교</button>';
picker.after(bar);

const times = bar.lastElementChild;
// 접을 때 iframe을 다시 만들면 사진 선택과 진행 상태가 사라진다.
const toggle = document.createElement('button');
toggle.id = 'demo-collapse';
toggle.textContent = '접기';
toggle.setAttribute('aria-expanded', 'true');
toggle.setAttribute('aria-label', '테스트 메뉴 접기');
bar.append(toggle);
toggle.onclick = () => {
  const small = document.body.classList.toggle('demo-compact');
  toggle.textContent = small ? '메뉴' : '접기';
  toggle.setAttribute('aria-expanded', String(!small));
  toggle.setAttribute('aria-label', small ? '테스트 메뉴 열기' : '테스트 메뉴 접기');
};
const dialog = document.createElement('dialog');
dialog.className = 'gpu-dialog';
dialog.setAttribute('aria-labelledby', 'compare-title');
dialog.innerHTML = `<form method="dialog"><button aria-label="닫기">닫기</button></form>
<h2 id="compare-title">사진 분석 시간 비교</h2>
<p>같은 파일을 선택해 주세요. 분석 버튼을 누른 뒤 첫 검수 사진이 보일 때까지 측정합니다. 완료 확인 시간에는 상태 조회 대기도 포함됩니다.</p>
<table><thead><tr><th>구간</th><th>기본</th><th>Home</th></tr></thead><tbody></tbody></table>
<p class="match"></p>
<small>분석 대기에는 상태 조회와 초안 요청이 포함됩니다. 이 창의 최근 성공 기록만 사용합니다. 새로고침하면 기록이 사라집니다.</small>`;
document.body.append(dialog);
const runs = { modal: {}, motion: {} };
let current;
const seconds = (n) => (n / 1000).toFixed(2) + '초';
function update() {
  if (!current) return;
  const run = runs[current];

  times.textContent =
    run.progress || (run.result ? seconds(run.result.total) + ' · 비교' : '시간 비교');
  const a = runs.modal.result,
    b = runs.motion.result;
  const body = dialog.querySelector('tbody');
  body.replaceChildren();
  for (const [label, key] of [
    ['사진 업로드', 'upload'],
    ['분석 요청 → 접수', 'accept'],
    ['접수 → 완료 확인', 'wait'],
    ['검수 목록 받기', 'drafts'],
    ['사진 표시', 'render'],
    ['전체', 'total'],
    ['상태 조회', 'polls'],
  ]) {
    const row = body.insertRow();
    row.insertCell().textContent = label;
    for (const r of [a, b])
      row.insertCell().textContent = !r ? '—' : key === 'polls' ? r[key] + '회' : seconds(r[key]);
  }
  dialog.querySelector('.match').textContent =
    !a || !b
      ? '두 환경의 결과가 모두 필요합니다.'
      : a.hash !== b.hash
        ? '서로 다른 파일입니다. 같은 사진으로 다시 시험해 주세요.'
        : a.total === b.total
          ? '같은 사진의 측정 시간이 같습니다.'
          : '같은 사진에서 ' +
            (a.total < b.total ? '기본 화면이 ' : 'Home 화면이 ') +
            seconds(Math.abs(a.total - b.total)) +
            ' 빨랐습니다.';
}
times.onclick = () => {
  update();
  dialog.showModal();
};

addEventListener('message', (e) => {
  if (e.origin !== location.origin || e.data?.type !== 'mafico-compare') return;
  const run = Object.values(runs).find((r) => r.frame && r.frame.contentWindow === e.source);
  if (!run) return;

  if (typeof e.data.progress === 'string') run.progress = e.data.progress;
  if (e.data.result) {
    run.result = e.data.result;
    run.progress = '';
  }
  update();
});
function show(gpu) {
  const route = location.hash.slice(1);
  const run = runs[gpu];
  if (!run.frame) {
    const frame = document.createElement('iframe');
    frame.title = gpu === 'modal' ? '앱 테스트 (기본)' : '앱 테스트 (Home)';
    frame.className = 'team-front';
    frame.allow = 'camera; geolocation; clipboard-write';
    const url = new URL('/login', location.origin);
    url.searchParams.set('gpu', gpu);
    url.searchParams.set('start', route || '/login');
    frame.src = url.href;
    run.frame = frame;
    panels.append(frame);
  }
  current = gpu;
  for (const r of Object.values(runs)) if (r.frame) r.frame.hidden = r !== run;
  const url = new URL(location.href);
  if (gpu === 'motion') url.searchParams.set('view', 'home');
  else url.searchParams.delete('view');
  url.searchParams.delete('topic');
  history.replaceState(null, '', url);
  document.body.classList.add('testing-front');
  buttons.forEach((b) =>
    b.setAttribute('aria-pressed', String(b === (gpu === 'modal' ? modal : motion))),
  );
  update();
}
modal.onclick = () => show('modal');
motion.onclick = () => show('motion');
tabs.addEventListener('click', (e) => {
  const other = e.target.closest('button');
  if (!other || other === motion || other === modal) return;
  document.body.classList.add('inspecting');
  document.querySelector('.mobile-switch').textContent = '앱 보기';
  document.body.classList.remove('testing-front');
  modal.setAttribute('aria-pressed', 'false');
  motion.setAttribute('aria-pressed', 'false');
});
const view = new URLSearchParams(location.search).get('view');
if (view !== 'model') show(['home', 'motion', 'home4060'].includes(view) ? 'motion' : 'modal');
sync();
