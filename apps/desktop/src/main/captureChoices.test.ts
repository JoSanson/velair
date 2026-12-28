import { describe, expect, it } from 'vitest';
import { captureChoices } from './captureChoices';

describe('captureChoices', () => {
  it('offers every screen under its display name, then the windows', () => {
    const choices = captureChoices(
      [
        { id: 'window:7:0', name: 'Notes', display_id: '' },
        { id: 'screen:1:0', name: 'Screen 1', display_id: '1' },
        { id: 'screen:2:0', name: 'Screen 2', display_id: '2' },
      ],
      [
        { id: 1, label: 'Built-in Retina Display' },
        { id: 2, label: 'DELL U2720Q' },
      ],
    );
    expect(choices.map((c) => [c.kind, c.label, c.id])).toEqual([
      ['screen', 'Built-in Retina Display', 'screen:1:0'],
      ['screen', 'DELL U2720Q', 'screen:2:0'],
      ['window', 'Notes', 'window:7:0'],
    ]);
  });

  it('numbers displays that share a name and falls back to the source name', () => {
    const choices = captureChoices(
      [
        { id: 'screen:1:0', name: 'Screen 1', display_id: '1' },
        { id: 'screen:2:0', name: 'Screen 2', display_id: '2' },
        { id: 'screen:3:0', name: 'Screen 3', display_id: '9' },
      ],
      [
        { id: 1, label: 'LG HDR 4K' },
        { id: 2, label: 'LG HDR 4K' },
      ],
    );
    expect(choices.map((c) => c.label)).toEqual(['LG HDR 4K (1)', 'LG HDR 4K (2)', 'Screen 3']);
  });

  it('drops nameless windows and shortens long titles', () => {
    const choices = captureChoices(
      [
        { id: 'window:1:0', name: '  ', display_id: '' },
        { id: 'window:2:0', name: 'x'.repeat(200), display_id: '' },
      ],
      [],
    );
    expect(choices).toHaveLength(1);
    expect(choices[0]?.label).toHaveLength(64);
    expect(choices[0]?.name).toHaveLength(200);
  });
});
