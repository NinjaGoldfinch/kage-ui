import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import * as kageUi from '../../src/lib/index.js';

describe('the package entry', () => {
	it('exports exactly these runtime names', () => {
		expect(Object.keys(kageUi).sort()).toEqual(
			[
				'ASSUMED_TRACK_WIDTH_PX',
				'CLUSTER_PX',
				'DEADBAND_S',
				'END_SLACK_S',
				'GOLD_READING_MAX_GAP_S',
				'GRAPH_HEIGHT',
				'GRAPH_WIDTH',
				'HIDDEN_KINDS',
				'LEAD_IN_S',
				'MARKER_PRIORITY',
				'MARKER_STYLE',
				'MAX_RULER_LABELS',
				'MarkerTimes',
				'MAX_TAIL_CLIP_S',
				'METRIC_META',
				'MIN_SKIP_S',
				'PLAYER_FEATURES',
				'RULER_LABEL_MIN_PX',
				'RULER_STEPS',
				'ReviewIcon',
				'Select',
				'TAIL_OUT_S',
				'TINT',
				'Timeline',
				'availableMetrics',
				'clamp',
				'clusterCentre',
				'clusterGlyph',
				'clusterMarkers',
				'defaultMetric',
				'displayTime',
				'downsample',
				'figureTint',
				'formatClock',
				'formatSigned',
				'formatSignedGold',
				'formatTime',
				'formatTimeRange',
				'goldSwing',
				'graphView',
				'groupMarkers',
				'isDeath',
				'isElder',
				'isOwnMetric',
				'isShown',
				'isTeamMetric',
				'leadMarker',
				'markerLabel',
				'markerRank',
				'markerRowTint',
				'markerStyle',
				'markerTint',
				'metricAt',
				'multikillLabel',
				'nextMarker',
				'parkedAtEnd',
				'pastWindowEnd',
				'pointerTime',
				'rulerLabels',
				'rulerStep',
				'seekTarget',
				'sideFromTeam',
				'splitByFootage',
				'valueText',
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
