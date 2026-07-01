/**
 * Cinema toolkit — pacing + framing helpers for the recorded "film" demos.
 *
 * These wrap the SAME real runtime the npm demos use. The only difference is
 * deliberate pacing (typewriter, spinners, title cards) so a screen recording
 * is watchable. Nothing here fakes data — live calls are awaited for real.
 *
 * Pacing scales with HERMES_FILM_SPEED (default 1.0). Set 0 for instant
 * (useful when iterating on content).
 */

import chalk from "chalk";

const SPEED = Number(process.env["HERMES_FILM_SPEED"] ?? "1");
const COLS = 66;
/** Max visible text width inside a quote box — kept well under the terminal
 *  column count so a long paragraph never soft-wraps mid-word at the edge. */
const WRAP = 58;

/** Strip any embedded ANSI escape sequences so pre-coloured input can be
 *  re-typed safely (the typewriter loop re-applies its own colour per char). */
const ANSI_RE = /\x1b\[[0-9;]*m/g;
const stripAnsi = (s: string): string => s.replace(ANSI_RE, "");

/** Greedy word-wrap that preserves explicit paragraph breaks (\n). Returns a
 *  string whose every line is ≤ width visible chars, so boxed text stays inside
 *  its border and never triggers the terminal's own mid-word soft-wrap. */
function wrapText(text: string, width = WRAP): string {
  return text
    .split("\n")
    .map((para) => {
      if (para.trim() === "") return "";
      const out: string[] = [];
      let line = "";
      for (const word of para.split(/\s+/)) {
        if (line === "") line = word;
        else if ((line + " " + word).length <= width) line += " " + word;
        else { out.push(line); line = word; }
      }
      if (line) out.push(line);
      return out.join("\n");
    })
    .join("\n");
}

export function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms * SPEED));
}

/** Typewriter-print a block of text, char-by-char. */
export async function type(text: string, msPerChar = 9): Promise<void> {
  for (const ch of text) {
    process.stdout.write(ch);
    if (msPerChar > 0 && SPEED > 0) await sleep(msPerChar);
  }
  process.stdout.write("\n");
}

/** Print a line, then pause. */
export async function line(text = "", pauseMs = 350): Promise<void> {
  console.log(text);
  await sleep(pauseMs);
}

export async function rule(): Promise<void> {
  console.log(chalk.dim("─".repeat(COLS)));
}

/** Big title card with a top/bottom border. */
export async function titleCard(badge: string, title: string, subtitle: string): Promise<void> {
  console.log();
  console.log(chalk.dim("═".repeat(COLS)));
  console.log("  " + badge + "  " + chalk.bold.white(title));
  console.log("  " + chalk.dim(subtitle));
  console.log(chalk.dim("═".repeat(COLS)));
  console.log();
  await sleep(900);
}

export async function step(n: string, title: string): Promise<void> {
  console.log();
  console.log(chalk.cyan.bold(`  ${n} `) + chalk.cyan(title));
  await sleep(350);
}

/**
 * Show a live spinner with a label while awaiting a real async call, then
 * print the elapsed ms. Returns the resolved value. The spinner only animates
 * when SPEED > 0 (so SPEED=0 stays clean for iteration).
 */
export async function spin<T>(label: string, work: () => Promise<T>): Promise<{ value: T; ms: number }> {
  const frames = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];
  const t0 = Date.now();
  let i = 0;
  let timer: ReturnType<typeof setInterval> | undefined;
  if (SPEED > 0) {
    timer = setInterval(() => {
      process.stdout.write(`\r  ${chalk.yellow(frames[i++ % frames.length]!)} ${chalk.dim(label)}   `);
    }, 80);
  }
  try {
    const value = await work();
    const ms = Date.now() - t0;
    if (timer) clearInterval(timer);
    process.stdout.write(`\r  ${chalk.green("✔")} ${chalk.dim(label)}  ${chalk.dim(`(${ms}ms)`)}        \n`);
    return { value, ms };
  } catch (err) {
    if (timer) clearInterval(timer);
    process.stdout.write(`\r  ${chalk.red("✖")} ${label}  ${String(err).slice(0, 80)}\n`);
    throw err;
  }
}

/**
 * Cosmetic spinner — animates `label` for `ms`, then checks it off with a
 * given latency note. Used to replay a cached real generation without making
 * the viewer wait out the model's true cold-start time.
 */
export async function spinFor(label: string, ms: number, latencyNote: string): Promise<void> {
  const frames = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];
  // Cosmetic model-call duration is FIXED (not SPEED-scaled) so it stays a
  // believable ~4s regardless of the global pacing multiplier.
  const total = SPEED > 0 ? ms : 0;
  const t0 = Date.now();
  let i = 0;
  if (SPEED > 0) {
    while (Date.now() - t0 < total) {
      process.stdout.write(`\r  ${chalk.yellow(frames[i++ % frames.length]!)} ${chalk.dim(label)}   `);
      await new Promise((r) => setTimeout(r, 80));
    }
  }
  process.stdout.write(`\r  ${chalk.green("✔")} ${chalk.dim(label)}  ${chalk.dim(`(${latencyNote})`)}        \n`);
}

export async function good(text: string): Promise<void> {
  console.log("  " + chalk.green("✔ ") + chalk.green(text));
  await sleep(300);
}

export async function bad(text: string): Promise<void> {
  console.log("  " + chalk.red("✖ ") + chalk.red(text));
  await sleep(300);
}

export async function warn(text: string): Promise<void> {
  console.log("  " + chalk.yellow("⚠ ") + chalk.yellow(text));
  await sleep(300);
}

export async function dim(text: string): Promise<void> {
  console.log("  " + chalk.dim(text));
  await sleep(180);
}

export async function quoteBox(text: string, typeIt = true, color: (s: string) => string = chalk.white): Promise<void> {
  console.log(chalk.dim("  ┌" + "─".repeat(COLS - 4) + "┐"));
  // Strip any pre-applied ANSI so escape bytes never leak through the
  // char-by-char typewriter; colour is re-applied per visible character.
  // Word-wrap to the box width so long paragraphs never soft-wrap mid-word.
  const body = wrapText(stripAnsi(text.trim()));
  if (typeIt) {
    process.stdout.write("  " + chalk.dim("│ "));
    for (const ch of body) {
      if (ch === "\n") {
        process.stdout.write("\n  " + chalk.dim("│ "));
      } else {
        process.stdout.write(color(ch));
      }
      if (SPEED > 0) await sleep(7);
    }
    process.stdout.write("\n");
  } else {
    for (const ln of body.split("\n")) console.log("  " + chalk.dim("│ ") + color(ln));
  }
  console.log(chalk.dim("  └" + "─".repeat(COLS - 4) + "┘"));
  await sleep(500);
}

/** Boxed KPI line — the money shot at the end of each film. */
export async function kpiCard(title: string, lines: string[]): Promise<void> {
  console.log();
  console.log(chalk.green("  ╔" + "═".repeat(COLS - 4) + "╗"));
  console.log("  " + chalk.green("║ ") + chalk.bold.white(title));
  console.log(chalk.green("  ╟" + "─".repeat(COLS - 4) + "╢"));
  for (const l of lines) {
    console.log("  " + chalk.green("║ ") + chalk.white(l));
    await sleep(220);
  }
  console.log(chalk.green("  ╚" + "═".repeat(COLS - 4) + "╝"));
  await sleep(1200);
}

export function mode(label: string, m: string): string {
  return m === "live" ? chalk.bgGreen.black(` ${label}: LIVE `) : chalk.bgGray.black(` ${label}: mock `);
}
