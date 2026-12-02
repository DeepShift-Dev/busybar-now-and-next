// The bar's time zone offset, in minutes as getTimezoneOffset gives them (480 for UTC-8).
//
// The app's own Date can keep one offset all year: in the emulator it stayed at UTC-8 through the night the clocks went
// back, while the bar's clock moved. The bar's /api/time carries the true offset ("2026-11-01T01:15:10-08:00"), so the
// app reads it there now and then; Date's offset is only the fallback.

/** The offset a time stamp ends with ("-08:00" is 480, "+05:30" is -330, "Z" is 0); null when it carries none. */
export function offsetFromStamp(stamp: string): number | null {
  const match = /([+-])(\d\d):?(\d\d)$/.exec(stamp);
  if (match === null) return stamp.endsWith("Z") ? 0 : null;
  const minutes = Number(match[2]) * 60 + Number(match[3]);
  return match[1] === "-" ? minutes : -minutes;
}

export interface Zone {
  /** The offset now. */
  readonly offset: number;
  /** Asks the bar again; resolves to whether the offset changed. A failure keeps what was known. */
  refresh(): Promise<boolean>;
}

export function createZone(readTime: () => Promise<string>): Zone {
  let known: number | null = null;
  const offset = (): number => known ?? new Date().getTimezoneOffset();
  return {
    get offset() {
      return offset();
    },
    async refresh() {
      const before = offset();
      try {
        const read = offsetFromStamp(await readTime());
        if (read !== null) known = read;
      } catch {
        return false;
      }
      return offset() !== before;
    },
  };
}
