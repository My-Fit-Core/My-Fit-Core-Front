"""팀 테스트 앱과 두 비교 탭에 같은 React 빌드를 배포한다. 실행 전 dist를 빌드한다."""
import base64
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tarfile
import tempfile
import time
from urllib.request import urlopen

TEAM = 'iscream'
PROJECT = 'prj_8mS3YDEhVM9E8zSEeZ9X4GiB9sfK'
ORG = 'team_B2VGuP59v9RmvVQ2ISmlNbAx'
HOST = 'mafico-demo.vercel.app'
CLI = shutil.which('vercel.cmd' if os.name == 'nt' else 'vercel')
DIST = Path('dist').resolve()


def vc(*args, directory=None):
    command = [CLI, *args, '--scope', TEAM]
    token = os.environ.get('MAFICO_TEAM_TEST_DEPLOY_TOKEN')
    if token:
        command.extend(['--token', token])
    result = subprocess.run(command, cwd=directory, stdout=subprocess.PIPE)
    if result.returncode:
        # 명령 전체에는 토큰이 들어갈 수 있다.
        raise RuntimeError(f'Vercel {args[0]} 실패 ({result.returncode})')
    return result.stdout


def api(path):
    return json.loads(vc('api', path, '--raw'))


def deployment_id(raw):
    """vercel deploy --json의 출력 형식이 버전마다 달라 여러 위치에서 배포 ID를 찾는다."""
    text = raw.decode('utf-8', errors='replace')
    try:
        data = json.loads(text)
    except ValueError:
        data = {}
    if isinstance(data, dict):
        nested = data.get('deployment')
        for value in ((nested or {}).get('id') if isinstance(nested, dict) else None, data.get('id'), data.get('uid')):
            if isinstance(value, str) and re.fullmatch(r'dpl_[A-Za-z0-9]+', value):
                return value
    found = re.search(r'dpl_[A-Za-z0-9]+', text)
    if found:
        return found[0]
    url = re.search(r'https://([a-z0-9-]+\.vercel\.app)', text)
    if url:
        return api('/v13/deployments/' + url[1])['id']
    raise RuntimeError('배포 결과에서 배포 ID를 찾지 못했습니다.')


def live():
    deployment = api('/v13/deployments/' + HOST)
    if deployment['projectId'] != PROJECT:
        raise RuntimeError('공개 주소가 팀 테스트 프로젝트와 일치하지 않습니다.')
    return deployment['id']


def restore(deployment, work):
    files = api(f'/v6/deployments/{deployment}/files')
    src = next(row for row in files if row['name'] == 'src')
    folder = next(row for row in src['children'] if row['name'] == '.vercel')
    parts = {int(m[1]): row['uid'] for row in folder['children']
             if (m := re.fullmatch(r'source\.tgz\.part(\d+)', row['name']))}
    if not parts or sorted(parts) != list(range(1, len(parts) + 1)):
        raise RuntimeError('기준 배포의 원본 압축 파일을 찾을 수 없습니다.')
    archive = work / 'source.tgz'
    with archive.open('wb') as out:
        for number in sorted(parts):
            digest = parts[number]
            data = base64.b64decode(api(f'/v8/deployments/{deployment}/files/{digest}')['data'], validate=True)
            if hashlib.sha1(data).hexdigest() != digest:
                raise RuntimeError('기준 배포 파일 해시가 다릅니다.')
            out.write(data)
    package = work / 'site'
    with tarfile.open(archive) as tf:
        if any(not (entry.isfile() or entry.isdir()) for entry in tf.getmembers()):
            raise RuntimeError('기준 배포에 보통 파일이나 폴더가 아닌 항목이 있습니다.')
        tf.extractall(package, filter='data')
    for required in ('team-app.html', 'team-front.js', 'vercel.json', 'spec/contracts/swagger.html', 'model-lab/index.html'):
        if not (package / required).is_file():
            raise RuntimeError(f'기준 배포 파일 누락: {required}')
    return package


def install_tester(package, entry):
    folder = Path(__file__).resolve().parents[1] / 'team-test'
    (package / 'team-front.js').write_bytes((folder / 'team-front.js').read_bytes())
    css = package / 'review.css'
    prefix, marker, _ = css.read_bytes().partition(b'/* gpu-compare */')
    if not marker:
        raise RuntimeError('비교 탭의 스타일 경계를 찾지 못했습니다.')
    css.write_bytes(prefix + marker + b'\n' + (folder / 'comparison.css').read_bytes())
    # 이전 탭 주소로 접속해도 같은 빌드를 받는다.
    (package / 'compare').mkdir(exist_ok=True)
    (package / 'compare' / 'index.html').write_bytes(entry)

    # 사용자가 열지 않은 Flutter 미리보기는 네트워크를 사용하지 않는다.
    review = package / 'review.js'
    text = review.read_text(encoding='utf-8')
    start = 'frame.src=url.href;'
    if 'const previewObserver=' not in text:
        if text.count(start) != 1:
            raise RuntimeError('미리보기 실행 위치를 확인하세요.')
        text = text.replace(start, '''const previewObserver=new IntersectionObserver(events=>{
  if(events.some(e=>e.isIntersecting)){
    previewObserver.disconnect();
    frame.src=url.href;
  }
});
previewObserver.observe(frame);''')
        review.write_text(text, encoding='utf-8')

    # 테스트 탭 초기화가 끝날 때까지 숨겨진 미리보기가 잠깐 나타나지 않게 한다.
    boot = package / 'review-entry.js'
    code = boot.read_text(encoding='utf-8')
    before = 'const sheet = document.createElement("link");'
    guard = 'document.body.classList.add("testing-front");'
    if guard not in code:
        if code.count(before) != 1:
            raise RuntimeError('테스트 페이지 초기화 위치를 확인하세요.')
        code = code.replace(before, 'if (new URLSearchParams(location.search).get("view") !== "model") ' + guard + '\n  ' + before)
    # 앱 코드를 받는 동안 메뉴도 읽는다. 배포할 때마다 이전 경로를 교체한다.
    script = re.search(rb'<script[^>]+src="(/team-react/[a-f0-9]{40}/assets/[a-zA-Z0-9_.-]+\.js)"', entry)
    if not script:
        raise RuntimeError('앱 진입 파일을 확인하세요.')
    code = re.sub(r'  // team-preload:begin.*?// team-preload:end\n', '', code, flags=re.S)
    preload = '''  // team-preload:begin
  if (document.body.classList.contains("testing-front")) {
    for (const href of ["/team-front.js", "/review-swagger.js", "APP_ENTRY"]) {
      const link = document.createElement("link");
      link.rel = "preload";
      link.as = "script";
      link.crossOrigin = "anonymous";
      link.href = href;
      document.head.append(link);
    }
  }
  // team-preload:end
'''.replace('APP_ENTRY', script[1].decode())
    if code.count('  ' + before) != 1:
        raise RuntimeError('테스트 화면의 스타일 로딩 위치를 확인하세요.')
    code = code.replace('  ' + before, preload + '  ' + before)
    boot.write_text(code, encoding='utf-8')


def assemble(package, sha):
    entry = (DIST / 'index.html').read_bytes()
    match = re.search(rb'<script[^>]+src="(/team-react/([a-f0-9]{40})/assets/[^"/]+\.js)"', entry)
    if not match or match[2].decode() != sha:
        raise RuntimeError('React 빌드의 기본 경로와 배포 커밋이 다릅니다.')
    assets = package / 'team-react'
    previous = re.search(rb'/team-react/([a-f0-9]{40})/', (package / 'team-app.html').read_bytes())
    keep = {sha, previous[1].decode() if previous else None}
    if assets.exists():
        for folder in assets.iterdir():
            if folder.is_dir() and re.fullmatch(r'[a-f0-9]{40}', folder.name) and folder.name not in keep:
                shutil.rmtree(folder)
    shutil.copytree(DIST, assets / sha, dirs_exist_ok=True)
    (package / 'team-app.html').write_bytes(entry)
    install_tester(package, entry)
    meta = package / '.vercel'
    meta.mkdir(exist_ok=True)
    (meta / 'project.json').write_text(json.dumps({'orgId': ORG, 'projectId': PROJECT}))
    asset = match[1].decode()
    paths = ['team-front.js', 'review.css', 'review-entry.js', 'review.js', 'compare/index.html']
    expected = {'/' + name: (package / name).read_bytes() for name in paths}
    expected[asset] = (package / asset.lstrip('/')).read_bytes()
    for path in ['/login', '/login?gpu=modal', '/login?gpu=home4060']:
        expected[path] = entry
    return expected


def verify(files):
    for attempt in range(6):
        try:
            for path, expected in files.items():
                with urlopen('https://' + HOST + path, timeout=20) as response:
                    if response.read() != expected:
                        raise RuntimeError('공개 파일이 새 빌드와 다릅니다.')
            return
        except (OSError, RuntimeError):
            if attempt == 5:
                raise
            time.sleep(5)


def deploy(sha):
    if not re.fullmatch(r'[0-9a-f]{40}', sha):
        raise ValueError('커밋 SHA를 확인하세요.')
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=os.name == 'nt') as tmp:
        baseline = live()
        package = restore(baseline, Path(tmp))
        expected = assemble(package, sha)
        raw = vc('deploy', '--json', '--yes', '--prod', '--skip-domain', '--archive=tgz',
                 '-m', 'teamFrontCommit=' + sha, directory=package)
        candidate = deployment_id(raw)
        if live() != baseline:
            raise RuntimeError('작업 중 공개 배포가 바뀌었습니다. 최신 배포로 다시 실행하세요.')
        if os.environ.get('GITHUB_ACTIONS') == 'true':
            ref = subprocess.check_output(['git', 'ls-remote', 'origin', 'refs/heads/develop']).split()
            if not ref or ref[0].decode() != sha:
                print('더 최근 develop 커밋이 있어 공개 주소를 유지합니다.')
                return
        vc('promote', candidate, '--yes', directory=package)
        try:
            verify(expected)
        except Exception:
            if live() == candidate:
                vc('promote', baseline, '--yes', directory=package)
            raise
        print(f'팀 테스트 배포 확인: {sha} / {candidate}', flush=True)


if __name__ == '__main__':
    deploy(sys.argv[1])
