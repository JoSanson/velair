export interface CaptureChoice {
  id: string;
  name: string;
  kind: 'screen' | 'window';
  label: string;
}

interface Source {
  id: string;
  name: string;
  display_id: string;
}

interface Display {
  id: number;
  label: string;
}

const MAX_LABEL = 64;

/**
 * What getDisplayMedia() can share, screens first, each under the name the user knows it by: the
 * display's own name rather than "Screen 2", numbered when two displays share one.
 */
export function captureChoices(sources: readonly Source[], displays: readonly Display[]): CaptureChoice[] {
  const screens = sources.filter((s) => s.id.startsWith('screen:'));
  const named = screens.map((s) => displays.find((d) => String(d.id) === s.display_id)?.label || s.name);
  const out: CaptureChoice[] = screens.map((s, i) => {
    const name = named[i] ?? s.name;
    const twins = named.filter((n) => n === name).length > 1;
    return { id: s.id, name: s.name, kind: 'screen', label: twins ? `${name} (${i + 1})` : name };
  });
  for (const s of sources) {
    if (!s.id.startsWith('window:') || !s.name.trim()) continue;
    const name = s.name.trim();
    out.push({
      id: s.id,
      name: s.name,
      kind: 'window',
      label: name.length > MAX_LABEL ? `${name.slice(0, MAX_LABEL - 1)}…` : name,
    });
  }
  return out;
}
