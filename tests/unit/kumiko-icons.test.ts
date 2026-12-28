import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { KumikoIcon } from '@/ui/icons/KumikoIcon';
import { kumikoIcons } from '@/ui/icons/kumiko-icons';

it('contains the 54 handoff icon keys', () => {
  expect(Object.keys(kumikoIcons)).toEqual([
    'projects',
    'team-board',
    'art-board',
    'pi-brief',
    'capacity',
    'backlog',
    'sprint-plan',
    'iteration',
    'dashboard',
    'settings',
    'search',
    'add',
    'filter',
    'export',
    'present',
    'refresh',
    'chevron',
    'expand',
    'copy-link',
    'more',
    'edit',
    'close-item',
    'check',
    'close',
    'arrow-right',
    'direction-in',
    'direction-out',
    'drag',
    'legend',
    'dependency',
    'dependency-external',
    'delivery-flow',
    'objective',
    'risk',
    'warning',
    'velocity',
    'calendar',
    'info',
    'lock',
    'unlock',
    'flag-missed',
    'flag-aging',
    'flag-blocked',
    'status-not-started',
    'status-in-progress',
    'status-done',
    'commit-committed',
    'commit-stretch',
    'commit-buffer',
    'location',
    'clock',
    'members',
    'work-item',
    'asanoha',
  ]);
});

it.each([
  [16, 1.75],
  [15, 2.2],
  [13, 2.2],
  [12, 2.6],
])('uses the handoff stroke at %i px', (size, stroke) => {
  const html = renderToStaticMarkup(
    createElement(KumikoIcon, { name: 'add', size }),
  );
  expect(html).toContain(`stroke-width="${stroke}"`);
});
