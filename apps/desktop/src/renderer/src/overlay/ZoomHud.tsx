import { zoomMeter, type ZoomHudPayload } from '@velair/shared';
import { useEffect, useMemo } from 'react';
import { invoke } from '../lib/api';
import { useLocale, useT } from '../lib/i18n';
import { useShell } from '../lib/store';
import styles from './ZoomHud.module.css';

/** Long enough to read between two keystrokes, short enough to be gone before the next glance. */
const VISIBLE_MS = 1100;
/** The first step from 100 % would be a 1 px sliver on a true scale. */
const MIN_FILL = 0.14;

/**
 * The zoom level, shown only while it changes. The meter fills from its centre: right when the page
 * is larger than normal, left when smaller, so "how far from 100 %" reads without the number.
 */
export function ZoomHud({ payload }: { payload: ZoomHudPayload }) {
  const t = useT();
  const locale = useLocale();
  const { zoom, previous, seq } = payload;
  useEffect(() => {
    const timer = setTimeout(() => {
      if (useShell.getState().overlay.kind === 'zoom') void invoke('overlay/hide', undefined);
    }, VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [seq]);
  const level = useMemo(
    () => new Intl.NumberFormat(locale, { style: 'percent' }).format(zoom),
    [locale, zoom],
  );
  const meter = zoomMeter(zoom);
  const fill = meter === 0 ? 0 : MIN_FILL + (1 - MIN_FILL) * Math.abs(meter);
  return (
    <div
      className={styles.hud}
      role="status"
      aria-label={t('overlay.zoom.label', { level })}
      data-testid="zoom-hud"
      data-change={zoom > previous ? 'in' : zoom < previous ? 'out' : 'none'}
    >
      <span
        className={styles.meter}
        data-side={meter < 0 ? 'out' : 'in'}
        data-neutral={meter === 0}
        aria-hidden="true"
      >
        <span className={styles.fill} style={{ transform: `scaleX(${fill})` }} />
        <span className={styles.notch} />
      </span>
      <span key={seq} className={styles.level} data-testid="zoom-level">
        {level}
      </span>
    </div>
  );
}
