import type { PgliteDatabase } from 'drizzle-orm/pglite';
import { createMilestone } from '@/application/calendar/calendar-service';
import { applySampleCatalog } from '@/application/categories/category-service';
import { createLocation } from '@/application/organization/calendar-reference-service';
import {
  createIteration,
  createPi,
} from '@/application/organization/cadence-service';
import { requireRecord } from '@/application/organization/errors';
import {
  createMember,
  createTeam,
  createTrain,
} from '@/application/organization/organization-service';
import {
  setLocalOperator,
  unlinkLocalOperator,
} from '@/application/preferences/preferences-service';
import {
  createFeature,
  createProject,
} from '@/application/registry/registry-service';
import { createTemplateItem } from '@/application/work-items/checklist-template-service';
import { createTag } from '@/application/work-items/tag-service';
import {
  closeWorkItem,
  duplicateWorkItem,
  removeWorkItem,
} from '@/application/work-items/work-item-lifecycle-service';
import {
  addComment,
  createWorkItem,
  listWorkItems,
  updateChecklistItem,
  updateWorkItem,
} from '@/application/work-items/work-item-service';
import { getServerTodayIsoDate } from '@/domain/calendar/iso-week';
import type { ChecklistKind, ChecklistStatus } from '@/domain/work-items';
import type { WorkItemDetail } from '@/domain/work-items/read-models';

type Ref = { id: string };

/** Fills an empty, migrated database. Sprint 2 is always the current Sprint. */
export async function seedMockData(
  db: PgliteDatabase,
  today = getServerTodayIsoDate(),
) {
  const monday = new Date(`${today}T00:00:00Z`);
  monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
  /** Date `offset` days from the Monday of the current week. */
  const day = (offset: number) => {
    const date = new Date(monday);
    date.setUTCDate(date.getUTCDate() + offset);
    return date.toISOString().slice(0, 10);
  };

  // Organization
  const art = await createTrain(db, { name: 'Payments ART' });
  const otherArt = await createTrain(db, { name: 'Platform ART' });
  const kestrel = await createTeam(db, { trainId: art.id, name: 'Kestrel' });
  const heron = await createTeam(db, { trainId: art.id, name: 'Heron' });
  const osprey = await createTeam(db, {
    trainId: otherArt.id,
    name: 'Osprey',
  });
  const manila = await createLocation(db, {
    code: 'MNL',
    name: 'Manila',
    countryCode: 'PH',
    timeZone: 'Asia/Manila',
    calendarSource: 'manual',
  });
  const member = (
    team: Ref,
    fullName: string,
    initials: string,
    role: string,
    avatarColor: string,
  ) =>
    createMember(
      db,
      {
        teamId: team.id,
        locationId: manila.id,
        fullName,
        initials,
        role,
        avatarColor,
      },
      { today: day(-14) },
    );
  const sam = await member(kestrel, 'Sam Rivera', 'SR', 'SM', '#2F62C8');
  const pat = await member(kestrel, 'Pat Okafor', 'PO', 'PO', '#7A4CC2');
  const lee = await member(
    kestrel,
    'Lee Tanaka',
    'LT',
    'Team member',
    '#2E8B57',
  );
  const noor = await member(
    kestrel,
    'Noor Haddad',
    'NH',
    'Team member',
    '#E8890C',
  );
  const kim = await member(heron, 'Kim Novak', 'KN', 'Team member', '#11806F');
  await member(osprey, 'Ash Moreau', 'AM', 'Team member', '#B8407E');
  const linkOperator = ({ id }: Ref) =>
    setLocalOperator(db, { memberId: id, detectedTimeZone: 'Asia/Manila' });
  await linkOperator(sam);

  // Categories, cadence and milestones
  const { categories } = await applySampleCatalog(db, { trainId: art.id });
  const { categories: otherCategories } = await applySampleCatalog(db, {
    trainId: otherArt.id,
  });
  const categoryId = (name: string, rows = categories) =>
    requireRecord(
      rows.filter((row) => row.name === name),
      name,
    ).id;
  const feature = categoryId('Feature development');
  const bug = categoryId('SW maintenance (bugs)');
  const enabler = categoryId('Enablers');
  const pi = await createPi(db, {
    trainId: art.id,
    name: 'PI 1',
    startDate: day(-14),
    endDate: day(39),
  });
  const nextPi = await createPi(db, {
    trainId: art.id,
    name: 'PI 2',
    startDate: day(42),
    endDate: day(95),
  });
  await createPi(db, {
    trainId: otherArt.id,
    name: 'PI 1',
    startDate: day(-14),
    endDate: day(39),
  });
  const sprint = (name: string, start: number, kind = 'development') =>
    createIteration(db, pi.id, {
      name,
      kind,
      startDate: day(start),
      endDate: day(start + 11),
    });
  const sprint1 = await sprint('Sprint 1', -14);
  const sprint2 = await sprint('Sprint 2', 0);
  const sprint3 = await sprint('Sprint 3', 14);
  await sprint('IP Sprint', 28, 'ip');
  const { milestone: freeze } = await createMilestone(db, {
    teamId: kestrel.id,
    name: 'Code freeze',
    date: day(4),
  });
  await createMilestone(db, {
    teamId: kestrel.id,
    name: 'PI demo',
    date: day(37),
  });

  // Projects and Features
  const checkout = await createProject(db, {
    trainId: art.id,
    name: 'Checkout',
    color: '#4A7FD4',
  });
  const refunds = await createProject(db, {
    trainId: art.id,
    name: 'Refunds',
    color: '#CC5A7A',
  });
  const identity = await createProject(db, {
    trainId: otherArt.id,
    name: 'Identity',
    color: '#2A9D8F',
  });
  const savedCards = await createFeature(db, {
    projectId: checkout.id,
    owningTeamId: kestrel.id,
    piId: pi.id,
    name: 'Saved cards',
    colorToken: 'sky',
  });
  const wallets = await createFeature(db, {
    projectId: checkout.id,
    owningTeamId: kestrel.id,
    piId: nextPi.id,
    name: 'Digital wallets',
    colorToken: 'lilac',
  });
  const partialRefunds = await createFeature(db, {
    projectId: refunds.id,
    owningTeamId: kestrel.id,
    piId: pi.id,
    name: 'Partial refunds',
    colorToken: 'rose',
  });
  const addressBook = await createFeature(db, {
    projectId: checkout.id,
    owningTeamId: heron.id,
    piId: pi.id,
    name: 'Address book',
    colorToken: 'moss',
  });

  // Heron and Osprey keep no templates, to show that state.
  const templates: [string, string, string[]][] = [
    [
      'full_story',
      'dor',
      [
        'Acceptance criteria agreed with PO',
        'Dependencies identified',
        'Sized by the Team',
      ],
    ],
    [
      'full_story',
      'dod',
      ['Code reviewed', 'Automated tests pass', 'Release note drafted'],
    ],
    ['light_story', 'dod', ['Code reviewed', 'Runbook updated']],
    ['bug', 'dor', ['Reproduced by the Team', 'Severity confirmed']],
    ['bug', 'dod', ['Regression test added', 'Fix verified in staging']],
  ];
  for (const [layoutKind, checklistKind, labels] of templates)
    for (const label of labels)
      await createTemplateItem(db, {
        teamId: kestrel.id,
        layoutKind,
        checklistKind,
        label,
      });

  // Work items
  const work = (
    title: string,
    category: string,
    fields: object = {},
    creationDate = today,
  ) =>
    createWorkItem(
      db,
      {
        projectId: checkout.id,
        teamId: kestrel.id,
        categoryId: category,
        title,
        ...fields,
      },
      { today: creationDate },
    );
  const setState = (item: WorkItemDetail, slug: string) =>
    updateWorkItem(
      db,
      item.id,
      {
        stateId: requireRecord(
          item.workflow.states.filter((state) => state.slug === slug),
          slug,
        ).id,
      },
      { today },
    );
  const setChecklist = async (
    item: WorkItemDetail,
    kind: ChecklistKind,
    statuses: ChecklistStatus[],
  ) => {
    for (const [index, { id }] of (
      item.checklists[kind]?.items ?? []
    ).entries()) {
      const status = statuses[index];
      if (status && status !== 'not_done')
        await updateChecklistItem(db, item.id, id, { status });
    }
  };
  // Comments take their author from the linked local operator.
  const comment = async (item: Ref, author: Ref, body: string) => {
    await unlinkLocalOperator(db, { memberId: sam.id });
    await linkOperator(author);
    await addComment(db, item.id, { body });
    await unlinkLocalOperator(db, { memberId: author.id });
    await linkOperator(sam);
  };
  const planned = (sprint: Ref, owner: Ref, feature: Ref = savedCards) => ({
    featureId: feature.id,
    sprintId: sprint.id,
    ownerId: owner.id,
  });

  const defaultCard = await work(
    'Preselect the default saved card at checkout',
    feature,
    {
      ...planned(sprint2, lee),
      sizeSp: 5,
      targetDate: day(3),
      milestoneId: freeze.id,
      userStory: {
        asA: 'returning customer',
        iWant: 'see my default card preselected',
        soThat: 'I can pay without re-entering my details',
      },
      description:
        'Use the card marked as default in the customer profile.\n\nIf the default card has expired, fall back to the most recently used valid card and show the expiry notice.',
      acceptanceCriteria: [
        'The default card is preselected when checkout opens',
        'An expired default card is never preselected',
        'Changing the card here does not change the profile default',
        'Guest checkout is unaffected',
      ],
      tagNames: ['checkout', 'card', 'cards', 'customer-request'],
    },
  );
  await setState(defaultCard, 'active');
  await setChecklist(defaultCard, 'ac', ['done', 'done', 'not_done', 'na']);
  await setChecklist(defaultCard, 'dor', ['done', 'done', 'done']);
  await setChecklist(defaultCard, 'dod', ['done']);
  await updateWorkItem(db, defaultCard.id, { sizeSp: 8 }, { today });
  await comment(
    defaultCard,
    pat,
    'Please keep the expiry notice wording the same as on the profile page.',
  );
  await comment(
    defaultCard,
    lee,
    'Will do. The fallback case is working locally; guest checkout needed no change.',
  );

  const blocked = await work(
    'Save a card during 3-D Secure verification',
    feature,
    {
      ...planned(sprint2, noor),
      sizeSp: 8,
      userStory: {
        asA: 'customer',
        iWant: 'save my card after bank verification',
        soThat: 'I do not have to add it again',
      },
      acceptanceCriteria: [
        'The card is saved only after verification succeeds',
      ],
      tagNames: ['cards', 'security'],
    },
  );
  await setState(blocked, 'active');
  await updateWorkItem(
    db,
    blocked.id,
    {
      isBlocked: true,
      blockedReason:
        'Waiting for sandbox credentials from the payment provider',
    },
    { today },
  );
  await comment(
    blocked,
    noor,
    'Raised with the provider; they expect to reply within two working days.',
  );

  const stretch = await work(
    'Let customers nickname their saved cards',
    feature,
    {
      ...planned(sprint2, lee),
      sizeSp: 2,
      commitmentType: 'stretch',
      stretchReason: 'Pull in only if the default card story finishes early',
      acceptanceCriteria: ['Nicknames are limited to 24 characters'],
      tagNames: ['cards'],
    },
  );
  await setState(stretch, 'quality_check');

  // Shows both planning warnings: Feature in another PI, target after milestone.
  await work('Show wallet buttons on the payment step', feature, {
    ...planned(sprint3, noor, wallets),
    sizeSp: 5,
    targetDate: day(23),
    milestoneId: freeze.id,
    userStory: {
      asA: 'mobile customer',
      iWant: 'pay with my wallet',
      soThat: 'checkout takes one tap',
    },
    acceptanceCriteria: ['Buttons appear only on supported devices'],
    tagNames: ['wallets', 'mobile'],
  });

  const readyToClose = await work(
    'Issue a refund for part of an order',
    feature,
    {
      projectId: refunds.id,
      ...planned(sprint2, noor, partialRefunds),
      sizeSp: 13,
      acceptanceCriteria: [
        'The amount cannot exceed the remaining balance',
        'The customer receives a receipt',
      ],
      tagNames: ['refunds'],
    },
  );
  await setState(readyToClose, 'acceptance');
  await setChecklist(readyToClose, 'ac', ['done', 'done']);
  await setChecklist(readyToClose, 'dor', ['done', 'done', 'done']);
  await setChecklist(readyToClose, 'dod', ['done', 'done', 'na']);

  const closed = await work(
    'List saved cards in the customer profile',
    feature,
    {
      ...planned(sprint1, lee),
      sizeSp: 3,
      acceptanceCriteria: ['Cards show brand, last four digits and expiry'],
      tagNames: ['cards'],
    },
    day(-14),
  );
  await setChecklist(closed, 'ac', ['done']);
  await setChecklist(closed, 'dor', ['done', 'done', 'done']);
  await setChecklist(closed, 'dod', ['done', 'done', 'done']);
  await closeWorkItem(db, closed.id, {}, { today });
  await work(
    'Review saved-card expiry edge cases',
    feature,
    { ...planned(sprint1, lee), sizeSp: 2 },
    day(-14),
  );

  const parked = await work(
    'Explain why a card was declined in plain language, including the next step the customer can take and when they should contact their bank instead of support',
    feature,
    { featureId: savedCards.id, piId: nextPi.id },
  );
  await setState(parked, 'parked');

  const removedStory = await work(
    'Import saved cards from the legacy store',
    feature,
    {
      featureId: savedCards.id,
      piId: pi.id,
      sizeSp: 20,
      tagNames: ['legacy'],
    },
  );
  await removeWorkItem(
    db,
    removedStory.id,
    {
      reason: 'Superseded by another item',
      note: 'Customers will add cards again at first checkout.',
    },
    { today },
  );

  const keys = await work('Rotate the card vault encryption keys', enabler, {
    ...planned(sprint2, lee),
    sizeSp: 3,
    description:
      'Rotate the keys without downtime and record the steps in the runbook.',
    acceptanceCriteria: [
      'Existing cards stay readable during rotation',
      'The old key is retired',
    ],
    tagNames: ['security'],
  });
  await setState(keys, 'active');
  await setChecklist(keys, 'ac', ['done']);
  await work(
    'Remove the unused v1 payment client',
    categoryId('Technical debt'),
    { tagNames: ['cleanup'] },
  );

  const flicker = await work(
    'Saved card list flickers after refresh on Android',
    bug,
    {
      ...planned(sprint2, noor),
      sizeSp: 2,
      tagNames: ['cards', 'mobile'],
      bug: {
        severity: 's2',
        environment: 'production',
        version: '4.12.0',
        deviceOs: 'Pixel 9 / Android 16',
        expectedResult: 'The list updates in place.',
        actualResult: 'The list disappears for about a second, then redraws.',
        rootCauseType: 'code',
        rootCause:
          'The list is keyed by position, so every refresh remounts each row.',
        reproSteps: [
          'Sign in with an account that has three or more cards',
          'Open Profile > Saved cards',
          'Pull down to refresh',
        ],
      },
    },
  );
  await setState(flicker, 'correcting');
  await setChecklist(flicker, 'dor', ['done', 'done']);
  await comment(flicker, noor, 'Reproduced on two devices. Fix is in review.');

  await work('Checkout returns an error for orders above 100 items', bug, {
    bug: {
      severity: 's1',
      environment: 'production',
      actualResult: 'The payment step shows a server error.',
    },
  });
  const currency = await work(
    'Refund receipt shows the wrong currency symbol',
    bug,
    {
      projectId: refunds.id,
      ...planned(sprint2, lee, partialRefunds),
      sizeSp: 1,
      bug: {
        severity: 's3',
        environment: 'staging',
        rootCauseType: 'data',
        reproSteps: ['Refund a EUR order', 'Open the receipt'],
      },
    },
  );
  await setState(currency, 'verification');
  const removedBug = await work('Pay button misaligned by one pixel', bug, {
    bug: { severity: 's4', environment: 'qa' },
  });
  await removeWorkItem(
    db,
    removedBug.id,
    { reason: 'Not reproducible' },
    { today },
  );

  // Other Teams, for filters and Move to another team
  await work('Reuse a saved address at checkout', feature, {
    teamId: heron.id,
    ...planned(sprint2, kim, addressBook),
    sizeSp: 3,
    tagNames: ['checkout'],
  });
  await work(
    'Support passkey sign-in',
    categoryId('Feature development', otherCategories),
    {
      projectId: identity.id,
      teamId: osprey.id,
      sizeSp: 8,
      tagNames: ['security'],
    },
  );
  await duplicateWorkItem(
    db,
    defaultCard.id,
    {
      title: 'Preselect the default saved card in the mobile app',
      copyDescription: true,
      copyAc: true,
      copyChecklists: true,
      copyTags: true,
      linkRelated: true,
    },
    { today },
  );
  await createTag(db, { name: 'unused-tag' });

  const { items } = await listWorkItems(db, { includeRemoved: true });
  return { workItems: items.length };
}
