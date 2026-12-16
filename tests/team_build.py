"""팀 테스트 배포마다 두 탭의 앱이 같은 커밋을 가리키는지 확인한다."""
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / ".github/scripts"))
import deploy_team_test as deploy


class TeamBuildTest(unittest.TestCase):
    def test_two_releases(self):
        with tempfile.TemporaryDirectory() as tmp:
            site = Path(tmp) / 'site'
            dist = Path(tmp) / 'dist'
            site.mkdir()
            (dist / 'assets').mkdir(parents=True)
            (site / 'team-app.html').write_text('old')
            (site / 'review.css').write_text('base{}/* gpu-compare */old')
            (site / 'review.js').write_text('frame.src=url.href;')
            (site / 'review-entry.js').write_text('  const sheet = document.createElement("link");')
            with patch.object(deploy, 'DIST', dist):
                for letter in ['a', 'a', 'b']:
                    sha = letter * 40
                    asset = f'/team-react/{sha}/assets/test.js'
                    entry = f'<script src="{asset}"></script>'.encode()
                    (dist / 'index.html').write_bytes(entry)
                    (dist / 'assets/test.js').write_bytes(sha.encode())
                    files = deploy.assemble(site, sha)
                    for path in ['/login', '/login?gpu=modal', '/login?gpu=motion', '/compare/index.html']:
                        self.assertEqual(files[path], entry)
                    self.assertIn(b"new URL('/login', location.origin)", files['/team-front.js'])
                    self.assertIn(b"show('motion')", files['/team-front.js'])
                    tester = files['/team-front.js'].decode('utf-8')
                    self.assertIn('앱 테스트 (Home)', tester)
                    self.assertIn("set('view', 'home')", tester)
                    self.assertNotIn('Home 4060', tester)
                    self.assertNotIn(b'check-home4060', files['/team-front.js'])
                    self.assertIn(b'dialog.showModal()', files['/team-front.js'])
                    self.assertEqual(files[asset], sha.encode())
                    self.assertEqual(files['/review-entry.js'].count(b'/team-react/'), 1)
                    self.assertIn(asset.encode(), files['/review-entry.js'])
                    self.assertEqual(files['/review.js'].count(b'const previewObserver='), 1)
                    self.assertEqual(files['/review.css'].count(b'/* gpu-compare */'), 1)
                with self.assertRaises(RuntimeError):
                    deploy.assemble(site, 'c' * 40)


if __name__ == '__main__':
    unittest.main()
