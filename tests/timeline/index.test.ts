import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import * as kageUi from '../../src/lib/index.js';

describe('the package entry', () => {
	it('exports exactly these runtime names', () => {
		expect(Object.keys(kageUi).sort()).toEqual(
			[
				'CLUSTER_PX',
				'DEADBAND_S',
				'END_SLACK_S',
				'GRAPH_HEIGHT',
				'GRAPH_WIDTH',
				'HIDDEN_KINDS',
				'LEAD_IN_S',
				'MARKER_PRIORITY',
				'MARKER_STYLE',
				'MAX_RULER_LABELS',
				'MAX_TAIL_CLIP_S',
				'METRIC_META',
				'MIN_SKIP_S',
				'RULER_STEPS',
				'TAIL_OUT_S',
				'TINT',
				'clamp',
				'clusterCentre',
				'clusterMarkers',
				'displayTime',
				'downsample',
				'formatClock',
				'formatSigned',
				'formatSignedGold',
				'formatTime',
				'graphView',
				'isDeath',
				'isElder',
				'isShown',
				'leadMarker',
				'markerLabel',
				'markerRank',
				'markerStyle',
				'markerTint',
				'metricAt',
				'multikillLabel',
				'nextMarker',
				'parkedAtEnd',
				'pastWindowEnd',
				'pointerTime',
				'rulerStep',
				'seekTarget',
				'sideFromTeam',
				'splitByFootage',
				'viewingWindow',
				'windowFraction'
			].sort()
		);
	});

	it('has no default export and no star re-export', () => {
		const text = readFileSync(join(import.meta.dirname, '../../src/lib/index.ts'), 'utf8');
		expect(text).not.toMatch(/export\s+default/);
		expect(text).not.toMatch(/export\s+\*/);
		expect('default' in kageUi).toBe(false);
	});
});
