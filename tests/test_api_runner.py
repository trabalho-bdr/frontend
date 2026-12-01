import runpy
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

RUNNER = Path(__file__).resolve().parents[1] / 'server' / 'run.py'


class ApiRunnerTests(unittest.TestCase):
    def test_import_does_not_start_a_server_and_reload_uses_this_project(self):
        with patch('uvicorn.run') as start, patch('dotenv.load_dotenv') as config:
            module = runpy.run_path(str(RUNNER))
            start.assert_not_called()
            config.assert_not_called()
            with patch.object(sys, 'argv', [str(RUNNER), '--reload', '--port', '8012']):
                module['main']()
            config.assert_called_once_with(RUNNER.parent / '.env')
            self.assertEqual(start.call_args.args, ('app:app',))
            self.assertEqual(start.call_args.kwargs['app_dir'], str(RUNNER.parent))
            self.assertEqual(start.call_args.kwargs['reload_dirs'], [str(RUNNER.parent)])
            self.assertTrue(start.call_args.kwargs['reload'])
            self.assertEqual(start.call_args.kwargs['port'], 8012)


if __name__ == '__main__':
    unittest.main()
