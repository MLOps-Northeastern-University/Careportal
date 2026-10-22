import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw/http';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CHART_THEMES } from '@/components/charts/theme';
import { fakeMessagesDb } from '@/features/messages/mocks/fakeMessages';
import { offTimeTrendChart } from '@/features/monitoring/charts/offTimeTrend';
import { fakePatientsDb } from '@/features/patients/mocks/fakeDb';
import { motorScoresChart } from '@/features/visits/charts/motorScores';
import type { SignedVisit } from '@/features/visits/model/visit';
import { escapeHtml } from '@/lib/html';
import { apiError, apiUrl } from '@/mocks/http';
import { server } from '@/mocks/server';
import { renderRoute } from '@/test/render';

/*
 * Text from outside the portal (names typed at registration, messages patients
 * send, the assistant's answers, the Backend's error messages) is shown as text,
 * never run as HTML, and never becomes a link out of the portal.
 */

const MARIA = '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e01';
const ATTACK = `<img src="x" onerror="window.mednovaInjected=1"><script>window.mednovaInjected=1</script>`;

declare global {
  interface Window {
    mednovaInjected?: number;
  }
}

beforeEach(() => {
  delete window.mednovaInjected;
});

/** Nothing from the attack made it into the page as HTML. */
function expectNothingRan() {
  expect(document.querySelector('img[src="x"]')).toBeNull();
  expect(document.querySelector('body script')).toBeNull();
  expect(document.querySelector('[onerror]')).toBeNull();
  expect(window.mednovaInjected).toBeUndefined();
}

/** Every link on the page goes to a page of the portal, or a place on this one. */
function expectOnlyPortalLinks() {
  const hrefs = [...document.querySelectorAll('a[href]')].map((link) => link.getAttribute('href')!);
  const elsewhere = hrefs.filter(
    (href) => !((href.startsWith('/') && !href.startsWith('//')) || href.startsWith('#')),
  );
  expect(hrefs.length).toBeGreaterThan(0);
  expect(elsewhere).toEqual([]);
}

describe('Text from outside the portal is shown, never run', () => {
  afterEach(() => {
    expectNothingRan();
  });

  it('a patient name, in the list and on their page', async () => {
    const user = userEvent.setup();
    fakePatientsDb.register(
      {
        full_name: ATTACK,
        phone: '+1 555 0199',
        age: 70,
        sex: 'female',
        conditions: ['parkinsons'],
        monitoring_days: 30,
      },
      'fake-staff-nurse',
    );
    renderRoute('/patients');

    const link = await screen.findByRole('link', { name: new RegExp(escapeRegExp(ATTACK)) });
    await user.click(link);

    expect(
      await screen.findByRole('heading', { level: 1, name: ATTACK }, { timeout: 10_000 }),
    ).toBeInTheDocument();
    expectOnlyPortalLinks();
  });

  it("a patient's message", async () => {
    fakeMessagesDb.add(MARIA, {
      sender: 'patient',
      sender_name: ATTACK,
      kind: 'text',
      body: `Help ${ATTACK} [click](javascript:alert(1)) https://evil.example`,
      sent_at: new Date().toISOString(),
      answered_at: null,
    });
    renderRoute(`/patients/${MARIA}/messages`);

    const thread = await screen.findByRole('list', { name: 'Messages with Maria Alvarez' });
    expect(await within(thread).findByText(/\[click\]\(javascript:alert\(1\)\)/)).toHaveTextContent(
      ATTACK,
    );
    expectOnlyPortalLinks();
  });

  it("the assistant's answer and its sources", async () => {
    const user = userEvent.setup();
    server.use(
      http.post(apiUrl('/v1/staff/patients/:patientId/assistant/questions'), () =>
        HttpResponse.json({
          answer: `Answer ${ATTACK}`,
          sources: [
            { kind: 'visit', label: ATTACK, visit_id: null },
            { kind: 'javascript:alert(1)', label: 'Bad kind', visit_id: null },
            { kind: 'https://evil.example', label: 'Elsewhere', visit_id: null },
          ],
        }),
      ),
    );
    renderRoute(`/patients/${MARIA}`, { signedInAs: 'doctor' });
    await screen.findByRole('heading', { level: 1, name: 'Maria Alvarez' });
    await user.click(await screen.findByRole('button', { name: 'Assistant' }));
    const pane = within(await screen.findByRole('dialog'));
    await user.click(
      await pane.findByRole('button', { name: 'Any falls or blood pressure problems?' }),
    );

    expect(await pane.findByText(`Answer ${ATTACK}`)).toBeInTheDocument();
    // The one source the portal knows links to the patient's page; the others are dropped.
    expect(pane.getByRole('link', { name: new RegExp(escapeRegExp(ATTACK)) })).toHaveAttribute(
      'href',
      `/patients/${MARIA}#visits`,
    );
    expect(pane.queryByText('Bad kind')).not.toBeInTheDocument();
    expect(pane.queryByText('Elsewhere')).not.toBeInTheDocument();
    expectOnlyPortalLinks();
  });

  it("the Backend's error message", async () => {
    server.use(http.get(apiUrl('/v1/staff/patients/:patientId'), () => apiError(400, ATTACK)));
    renderRoute(`/patients/${MARIA}`);

    expect(await screen.findByText(ATTACK, {}, { timeout: 10_000 })).toBeInTheDocument();
  }, 20_000);
});

describe('Chart tooltips, the one place HTML is built', () => {
  const theme = CHART_THEMES.light;
  type Formatter = (params: unknown) => string;
  const tooltipOf = (option: unknown) =>
    (option as { tooltip: { formatter: Formatter } }).tooltip.formatter;

  it("refuses a day from the Backend that isn't a date, rather than showing it", () => {
    const trend = {
      timezone: 'UTC',
      offHoursBaseline: 2,
      days: [{ day: ATTACK, offHours: 3, dyskinesiaHours: 1, wearTime: 0.9 }],
    };
    expect(() => tooltipOf(offTimeTrendChart(trend, theme).option)([{ dataIndex: 0 }])).toThrow(
      RangeError,
    );
  });

  it('escapes the score and the series name', () => {
    const { option } = motorScoresChart(
      [
        {
          visitedAt: new Date('2026-10-01'),
          updrsPart3Total: 30,
          medicationState: 'on',
        } as SignedVisit,
      ],
      new Date('2026-10-21'),
      theme,
    );
    const html = tooltipOf(option)({
      value: [Date.parse('2026-10-01'), ATTACK],
      seriesName: ATTACK,
    });

    expect(html).not.toContain('<img');
    expect(html).not.toContain('<script');
    expect(html).toContain('&lt;img');
  });
});

describe('escapeHtml', () => {
  it('escapes every character that can start markup or end an attribute', () => {
    expect(escapeHtml(`<a href="x" title='y'>&</a>`)).toBe(
      '&lt;a href=&quot;x&quot; title=&#39;y&#39;&gt;&amp;&lt;/a&gt;',
    );
  });

  it('leaves plain text alone', () => {
    expect(escapeHtml('OFF 3.5 h · 19 Oct')).toBe('OFF 3.5 h · 19 Oct');
  });
});

function escapeRegExp(text: string) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
