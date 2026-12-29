import { expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { kumikoIcons } from '../../src/ui/icons/kumiko-icons';
import { KumikoIcon } from '../../src/ui/icons/KumikoIcon';
it('preserves all 54 icons and their common SVG geometry', () => {
  expect(Object.keys(kumikoIcons)).toHaveLength(54);
  expect(Object.keys(kumikoIcons).sort()).toEqual(
    'projects,team-board,art-board,pi-brief,capacity,backlog,sprint-plan,iteration,dashboard,settings,search,add,filter,export,present,refresh,chevron,expand,copy-link,more,edit,close-item,check,close,arrow-right,direction-in,direction-out,drag,legend,dependency,dependency-external,delivery-flow,objective,risk,warning,velocity,calendar,info,lock,unlock,flag-missed,flag-aging,flag-blocked,status-not-started,status-in-progress,status-done,commit-committed,commit-stretch,commit-buffer,location,clock,members,work-item,asanoha'
      .split(',')
      .sort(),
  );
  for (const name of Object.keys(kumikoIcons) as (keyof typeof kumikoIcons)[]) {
    const svg = renderToStaticMarkup(createElement(KumikoIcon, { name }));
    for (const attribute of [
      'viewBox="0 0 24 24"',
      'fill="none"',
      'stroke="currentColor"',
      'stroke-width="1.75"',
      'stroke-linejoin="miter"',
      'stroke-miterlimit="10"',
      'stroke-linecap="butt"',
    ])
      expect(svg).toContain(attribute);
  }
  expect(kumikoIcons['delivery-flow']).toContain('stroke="#FFFFFF"');
  expect(kumikoIcons['commit-buffer']).toContain('stroke-dasharray');
  for (const name of [
    'warning',
    'flag-missed',
    'flag-aging',
    'flag-blocked',
    'status-not-started',
    'status-in-progress',
    'status-done',
    'commit-committed',
    'commit-stretch',
    'commit-buffer',
  ] as const)
    expect(kumikoIcons[name]).not.toContain('currentColor');
});

it('preserves the semantic glyph fills and contrast strokes', () => {
  const attributes = {
    warning: ['fill="#C2600E"', 'fill="#FFFFFF"'],
    'flag-missed': ['fill="#D9443A"', 'fill="#FFFFFF"', 'stroke="#FFFFFF"'],
    'flag-aging': ['fill="#E39A1B"', 'stroke="#1A1B22"'],
    'flag-blocked': ['fill="#D9443A"', 'fill="#FFFFFF"'],
    'status-not-started': ['stroke="#67635C"', '<circle'],
    'status-in-progress': ['fill="#2F62C8"'],
    'status-done': ['fill="#2E7D46"', 'stroke="#FFFFFF"'],
    'commit-committed': ['M12 6 L17.2 9', 'fill="#3E9A5B"', 'stroke="#FFFFFF"'],
    'commit-stretch': ['fill="#F2C230"', 'fill="none"', 'stroke="#1A1B22"'],
    'commit-buffer': ['stroke="#8A8D96"', 'stroke-dasharray="2.6 2"'],
  } as const;
  for (const [name, expected] of Object.entries(attributes)) {
    const markup = kumikoIcons[name as keyof typeof kumikoIcons];
    for (const attribute of expected) expect(markup).toContain(attribute);
    expect(markup).not.toMatch(/(?:fill|stroke)="#(?:000000|000)"/i);
  }
});
