#!/usr/bin/env python3
"""
Narration-driven explainer compositor.

Unlike the old fixed-duration cut, every explainer scene is held on screen for
EXACTLY the span the voiceover spends on it (boundaries measured from the
narration with Whisper word timestamps). The terminal demo then starts on the
"now watch it ... live" cue and is paced so it finishes a few seconds after the
voiceover — no trailing dead air, no frozen silent tail. A branded outro card
closes each cut, and the narration is loudness-normalised to web level.

Run from repo root:  python3 videos/brand/build_explained.py [conduct|helm|waybill|all]
"""
import json, math, os, subprocess, sys, re

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
B = os.path.join(ROOT, "videos", "brand")
EXP = os.path.join(B, "exp")
os.environ["PATH"] = "/opt/homebrew/bin:" + os.environ.get("PATH", "")

XF      = 0.5    # crossfade between every clip
LEAD    = 0.25   # silence before the VO starts (and scene 1 extended to match)
TAIL    = 6.0    # how long the terminal keeps running past the end of the VO
OUTRO   = 2.6    # outro card hold
FPS     = 30
MAXSPEED = 1.5   # never speed the terminal more than this

# Scene-start boundaries inside each narration (seconds), from Whisper word
# timestamps. Order: problem, product, pipeline, safety, terminal-cue, vo_end.
TIMINGS = {
    "conduct": dict(bounds=[0.0, 9.78, 15.04, 37.20, 49.46], voice="conduct/narration_explainer.mp3"),
    "helm":    dict(bounds=[0.0, 7.58, 15.76, 26.22, 42.84], voice="helm/narration_explainer.mp3"),
    "waybill": dict(bounds=[0.0, 5.06, 11.58, 36.54, 40.72], voice="waybill/narration_explainer.mp3"),
}
SCENES = ["problem", "product", "pipeline", "safety"]


def run(cmd):
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode != 0:
        sys.stderr.write(" ".join(cmd[:6]) + " ...\n" + r.stderr[-1500:] + "\n")
        raise SystemExit(f"ffmpeg failed ({r.returncode})")
    return r


def probe_dur(path):
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                        "-of", "csv=p=0", path], capture_output=True, text=True)
    return float(r.stdout.strip())


def content_end(path):
    """Last timestamp the terminal frame still changes (drop the frozen idle tail)."""
    r = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", path,
                        "-vf", "freezedetect=n=-60dB:d=0.4", "-map", "0:v", "-f", "null", "-"],
                       capture_output=True, text=True)
    starts = re.findall(r"freeze_start:\s*([0-9.]+)", r.stderr)
    return float(starts[-1]) if starts else probe_dur(path)


def kenburns(png, length, out):
    frames = max(1, round(length * FPS))
    vf = (f"scale=3840:2160,zoompan=z='min(zoom+0.00035,1.06)':"
          f"x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d={frames}:s=1920x1080:fps={FPS},"
          f"format=yuv420p,setsar=1")
    run(["ffmpeg", "-y", "-v", "error", "-loop", "1", "-i", png, "-filter_complex", vf,
         "-t", f"{length:.3f}", "-r", str(FPS), "-c:v", "libx264", "-preset", "medium",
         "-crf", "19", "-pix_fmt", "yuv420p", out])


def build(project):
    t = TIMINGS[project]
    bounds = t["bounds"]
    voice = os.path.join(ROOT, "videos", t["voice"])
    rec = os.path.join(ROOT, "videos", f"{project}.mp4")
    frame = os.path.join(B, f"{project}_frame.png")
    outro_png = os.path.join(B, f"{project}_outro.png")
    out = os.path.join(ROOT, "videos", f"{project}_explained.mp4")

    vo_dur = probe_dur(voice)
    audio_end = LEAD + vo_dur
    ce = content_end(rec)

    # scene hold times (on-screen seconds), lead folded into the first scene
    holds = [bounds[i + 1] - bounds[i] for i in range(4)]
    holds[0] += LEAD
    terminal_start = sum(holds)            # absolute time the terminal appears

    # pace the terminal so it ends ~TAIL after the VO, capped at MAXSPEED
    desired = (audio_end + TAIL) - terminal_start
    speed = 1.0 if ce <= desired else min(MAXSPEED, ce / desired)
    term_hold = ce / speed
    term_tail = 0.6                        # frozen KPI tail for the crossfade into outro

    hold = holds + [term_hold, OUTRO]      # 6 clips
    Bk = [0.0]
    for h in hold:
        Bk.append(Bk[-1] + h)
    total = Bk[-1]

    print(f"[{project}] vo={vo_dur:.1f}s  term_content={ce:.1f}s  speed={speed:.2f}x  "
          f"term_hold={term_hold:.1f}s  terminal@{terminal_start:.1f}s  total={total:.1f}s")

    tmp = []
    def tpath(n):
        p = os.path.join(B, f"_b_{project}_{n}.mp4"); tmp.append(p); return p

    # 1) scene Ken-Burns clips (each holds[i] + XF for crossfade tail)
    scene_clips = []
    for i, s in enumerate(SCENES):
        c = tpath(f"s{i}")
        kenburns(os.path.join(EXP, f"{project}_{s}.png"), hold[i] + XF, c)
        scene_clips.append(c)

    # 2) terminal clip: trim active content -> speed -> overlay on branded frame -> freeze tail
    term_clip = tpath("term")
    fc = (f"[1:v]trim=0:{ce:.3f},setpts=(PTS-STARTPTS)/{speed:.6f},"
          f"scale=1200:818:flags=lanczos,fps={FPS},setsar=1[t];"
          f"[0:v]scale=1920:1080,setsar=1[bg];"
          f"[bg][t]overlay=360:194:shortest=1,format=yuv420p,"
          f"tpad=stop_mode=clone:stop_duration={term_tail}[v]")
    run(["ffmpeg", "-y", "-v", "error", "-loop", "1", "-i", frame, "-i", rec,
         "-filter_complex", fc, "-map", "[v]", "-t", f"{term_hold + term_tail:.3f}",
         "-r", str(FPS), "-c:v", "libx264", "-preset", "medium", "-crf", "18",
         "-pix_fmt", "yuv420p", term_clip])

    # 3) outro card (gentle zoom + fade-out at the very end)
    outro_clip = tpath("outro")
    ol = OUTRO + XF
    frames = max(1, round(ol * FPS))
    vf = (f"scale=3840:2160,zoompan=z='min(zoom+0.0003,1.05)':x='iw/2-(iw/zoom/2)':"
          f"y='ih/2-(ih/zoom/2)':d={frames}:s=1920x1080:fps={FPS},"
          f"fade=t=out:st={ol-0.6:.3f}:d=0.6,format=yuv420p,setsar=1")
    run(["ffmpeg", "-y", "-v", "error", "-loop", "1", "-i", outro_png, "-filter_complex", vf,
         "-t", f"{ol:.3f}", "-r", str(FPS), "-c:v", "libx264", "-preset", "medium",
         "-crf", "19", "-pix_fmt", "yuv420p", outro_clip])

    # 4) xfade the 6 clips with absolute offsets = boundary - XF
    clips = scene_clips + [term_clip, outro_clip]
    parts = [f"[{i}:v]setsar=1,fps={FPS}[v{i}]" for i in range(len(clips))]
    cur = "v0"
    for k in range(1, len(clips)):
        off = Bk[k] - XF
        outl = "vout" if k == len(clips) - 1 else f"x{k}"
        parts.append(f"[{cur}][v{k}]xfade=transition=fade:duration={XF}:offset={off:.3f}[{outl}]")
        cur = outl
    silent = tpath("silent")
    run(["ffmpeg", "-y", "-v", "error", *sum([["-i", c] for c in clips], []),
         "-filter_complex", ";".join(parts), "-map", "[vout]", "-t", f"{total:.3f}",
         "-r", str(FPS), "-c:v", "libx264", "-preset", "medium", "-crf", "18",
         "-pix_fmt", "yuv420p", silent])

    # 5) mux loudness-normalised narration (delayed by LEAD); video runs longer than VO
    ms = round(LEAD * 1000)
    af = f"loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000,adelay={ms}|{ms}"
    run(["ffmpeg", "-y", "-v", "error", "-i", silent, "-i", voice,
         "-filter_complex", f"[1:a]{af}[a]", "-map", "0:v", "-map", "[a]",
         "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", "48000", out])

    for p in tmp:
        try: os.remove(p)
        except OSError: pass
    print(f"[{project}] DONE -> {out}  ({probe_dur(out):.1f}s)")


if __name__ == "__main__":
    which = sys.argv[1] if len(sys.argv) > 1 else "all"
    targets = ["conduct", "helm", "waybill"] if which == "all" else [which]
    for p in targets:
        build(p)
