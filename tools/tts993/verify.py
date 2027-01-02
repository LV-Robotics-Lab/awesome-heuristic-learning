"""Compare the 993-byte acoustic engine against the browser instrumentation."""
import runpy
from pathlib import Path

runpy.run_path(str(Path(__file__).resolve().parents[1]/'tinytts'/'verify.py'))['verify']('tts993')
