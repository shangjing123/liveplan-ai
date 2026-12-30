from pathlib import Path
import subprocess
import sys

if __package__:
    from .video_assets import AAC, FFMPEG, OUT
else:
    from video_assets import AAC, FFMPEG, OUT

BASE_VIDEO = OUT / "qianchuan_douyin_human_slow_trimmed.mp4"
OUT_VIDEO = OUT / "qianchuan_douyin_real_voice.mp4"


def audio_command(voice):
    return [
        *FFMPEG, "-i", str(BASE_VIDEO), "-i", str(voice),
        "-map", "0:v:0", "-map", "1:a:0", "-c:v", "copy",
        *AAC, "-shortest", str(OUT_VIDEO),
    ]


def main():
    if len(sys.argv) != 2:
        print("Usage: python3 tools/replace_douyin_audio.py /path/to/voice.m4a")
        sys.exit(2)
    voice = Path(sys.argv[1]).expanduser().resolve()
    if not voice.exists():
        print(f"Voice file not found: {voice}")
        sys.exit(1)
    if not BASE_VIDEO.exists():
        print(f"Base video not found: {BASE_VIDEO}")
        sys.exit(1)

    subprocess.run(audio_command(voice), check=True)
    print(f"Wrote {OUT_VIDEO}")


if __name__ == "__main__":
    main()
