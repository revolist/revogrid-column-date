import { test, expect, type Page } from '@playwright/test';
async function open(page: Page, query = '') {
  await page.goto('/tests/editor.html' + query);
  const cell = page.locator('[data-rgrow="0"][data-rgcol="0"]').first();
  await cell.click();
  await page.keyboard.press('Enter');
  return page.locator('.revo-float input.revo-date-input');
}
test('keyboard-first mode focuses/selects and stages masked typing until Tab, then navigates', async ({
  page,
}) => {
  const input = await open(page);
  await expect(input).toBeFocused();
  expect(
    await input.evaluate((el: HTMLInputElement) => [
      el.selectionStart,
      el.selectionEnd,
    ]),
  ).toEqual([0, 4]);
  await expect(page.locator('.revo-date-dialog')).toBeHidden();
  await page.keyboard.type('20261120');
  await expect(input).toHaveValue('2026-11-20');
  expect(
    await page.locator('revo-grid').evaluate((el: any) => el.source[0].date),
  ).toBe('2026-11-11');
  await page.keyboard.press('Tab');
  await expect(page.locator('.revo-float')).toHaveCount(0);
  expect(
    await page.locator('revo-grid').evaluate((el: any) => el.source[0].date),
  ).toBe('2026-11-20');
  expect(
    await page
      .locator('revo-grid')
      .evaluate(async (el: any) => (await el.getFocused()).column.prop),
  ).toBe('next');
});
test('invalid dates stay editable and Escape cancels', async ({ page }) => {
  const input = await open(page, '?bounded');
  for (const text of ['2026-02-30', '2026-11-13', '2026-11-', '2026-12-01']) {
    await input.fill(text);
    await page.keyboard.press('Enter');
    await expect(input).toBeFocused();
    await expect(input).toHaveAttribute('aria-invalid', 'true');
  }
  await input.fill('2026-11-21');
  await page.keyboard.press('Escape');
  await expect(page.locator('.revo-float')).toHaveCount(0);
  expect(
    await page.locator('revo-grid').evaluate((el: any) => el.source[0].date),
  ).toBe('2026-11-11');
});
test('calendar remains available and default calendar-first behavior remains unchanged', async ({
  page,
}) => {
  await open(page);
  await page.locator('.revo-date-toggle').click();
  const picker = page.getByRole('dialog');
  const year = picker.getByRole('combobox', { name: 'Choose year' });
  await year.click();
  await picker.getByRole('option', { name: '2027', exact: true }).click();
  await expect(
    picker.getByRole('grid', { name: /November 2027/ }),
  ).toBeVisible();
  await year.click();
  await picker.getByRole('option', { name: '2026', exact: true }).click();
  await picker.getByRole('gridcell', { name: /20 November 2026/ }).click();
  await expect(page.locator('.revo-float')).toHaveCount(0);
  expect(
    await page.locator('revo-grid').evaluate((el: any) => el.source[0].date),
  ).toBe('2026-11-20');
  await page.goto('/tests/editor.html?calendar');
  await page.locator('[data-rgrow="0"][data-rgcol="0"]').first().dblclick();
  const defaultPicker = page.getByRole('dialog');
  await expect(defaultPicker.getByRole('grid')).toBeVisible();
  expect(
    await defaultPicker.evaluate((dialog) =>
      dialog.contains(document.activeElement),
    ),
  ).toBe(true);
  const month = defaultPicker.getByRole('combobox', { name: 'Choose month' });
  await month.click();
  await defaultPicker.getByRole('option', { name: 'Dec', exact: true }).click();
  await expect(
    defaultPicker.getByRole('grid', { name: /December 2026/ }),
  ).toBeVisible();
  await month.click();
  await defaultPicker.getByRole('option', { name: 'Nov', exact: true }).click();
  await defaultPicker
    .getByRole('gridcell', { name: /20 November 2026/ })
    .click();
  await expect(page.locator('.revo-date-editor')).toHaveCount(0);
  expect(
    await page.locator('revo-grid').evaluate((grid) => grid.source[0].date),
  ).toBe('2026-11-20');
});
test.describe('Date storage east of UTC', () => {
  test.use({ timezoneId: 'Europe/Helsinki' });

  test('typed and picked dates reopen on the saved day', async ({ page }) => {
    const input = await open(page, '?asDate');
    const grid = page.locator('revo-grid');
    const cell = page.locator('[data-rgrow="0"][data-rgcol="0"]').first();

    await input.fill('2026-11-20');
    await page.keyboard.press('Enter');
    await expect(input).toHaveCount(0);
    expect(
      await grid.evaluate((el: any) => el.source[0].date.toISOString()),
    ).toBe('2026-11-20T00:00:00.000Z');

    await cell.dblclick();
    await expect(input).toHaveValue('2026-11-20');
    await page.locator('.revo-date-toggle').click();
    await page.getByRole('gridcell', { name: /21 November 2026/ }).click();
    await expect(input).toHaveCount(0);
    await cell.dblclick();
    await expect(input).toHaveValue('2026-11-21');
  });
});

test('rejects impossible dates in keyboard-first mode without a mask', async ({
  page,
}) => {
  const input = await open(page, '?noMask');
  await input.fill('2026-02-30');
  await page.keyboard.press('Enter');
  await expect(input).toBeFocused();
  await expect(input).toHaveValue('2026-02-30');
  expect(
    await page.locator('revo-grid').evaluate((el: any) => el.source[0].date),
  ).toBe('2026-11-11');
});

test('calendar-first keeps its custom adapter even with the mask option', async ({
  page,
}) => {
  const input = await open(page, '?calendar&custom&mask');
  await expect(page.locator('.revo-date-dialog')).toBeVisible();
  await expect(input).toHaveValue('11.11.2026');
});

test('Shift+Tab moves left, clearing is staged, and removed grids release floating editors', async ({
  page,
}) => {
  const input = await open(page);
  await input.fill('20261121');
  await expect(input).toHaveValue('2026-11-21');
  await page.keyboard.press('Tab');
  await expect(page.locator('.revo-float')).toHaveCount(0);
  await expect
    .poll(() =>
      page
        .locator('revo-grid')
        .evaluate(async (el: any) => (await el.getFocused()).column.prop),
    )
    .toBe('next');
  await page.keyboard.press('Enter');
  await expect(page.locator('revogr-edit input')).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(page.locator('revogr-edit')).toHaveCount(0);
  await expect
    .poll(() =>
      page
        .locator('revo-grid')
        .evaluate(async (el: any) => (await el.getFocused()).column.prop),
    )
    .toBe('date');
  await page.keyboard.press('Enter');
  await expect(input).toBeFocused();
  await input.fill('');
  await expect(input).toHaveValue('____-__-__');
  expect(
    await page.locator('revo-grid').evaluate((el: any) => el.source[0].date),
  ).toBe('2026-11-21');
  await page.keyboard.press('Enter');
  await expect
    .poll(() =>
      page.locator('revo-grid').evaluate((el: any) => el.source[0].date),
    )
    .toBe('');
  await page.locator('[data-rgrow="0"][data-rgcol="0"]').first().dblclick();
  await expect(input).toBeVisible();
  await page.locator('revo-grid').evaluate((el) => el.remove());
  await expect(page.locator('.revo-float')).toHaveCount(0);
});

test('retains custom date adapters without a mask', async ({ page }) => {
  const input = await open(page, '?custom');
  await expect(input).toHaveValue('11.11.2026');
  await input.fill('20.11.2026');
  await page.keyboard.press('Enter');
  await expect
    .poll(() =>
      page.locator('revo-grid').evaluate((el: any) => el.source[0].date),
    )
    .toBe('2026-11-20');
});

test.describe('Date display west of UTC', () => {
  test.use({ timezoneId: 'America/Los_Angeles' });

  test('tabbing out of an untouched date preserves its timestamp', async ({
    page,
  }) => {
    await page.goto('/tests/editor.html?asDate');
    const grid = page.locator('revo-grid');
    await grid.evaluate((el) => {
      el.source = [{ date: new Date('2026-11-11T23:15:16Z'), next: 'next' }];
    });
    const cell = page.locator('[data-rgrow="0"][data-rgcol="0"]').first();
    await cell.dblclick();
    await expect(page.locator('.revo-date-input')).toHaveValue('2026-11-11');
    await page.keyboard.press('Tab');
    await expect(page.locator('.revo-date-input')).toHaveCount(0);
    expect(await grid.evaluate((el) => el.source[0].date.toISOString())).toBe(
      '2026-11-11T23:15:16.000Z',
    );
  });

  test('displays the same day before and after reopening', async ({ page }) => {
    const input = await open(page, '?asDate');
    const cell = page.locator('[data-rgrow="0"][data-rgcol="0"]').first();
    await input.fill('2026-11-20');
    await page.keyboard.press('Enter');
    await expect(input).toHaveCount(0);
    await expect(cell.locator('.cell-value-wrapper')).toHaveText('2026-11-20');
    await cell.dblclick();
    await expect(input).toHaveValue('2026-11-20');
  });
});

test('rejects dates outside the supported calendar years', async ({ page }) => {
  const input = await open(page);
  await input.fill('0099-01-01');
  await page.keyboard.press('Enter');
  await expect(input).toHaveValue('0099-01-01');
  await expect(input).toHaveAttribute('aria-invalid', 'true');
  expect(
    await page.locator('revo-grid').evaluate((grid) => grid.source[0].date),
  ).toBe('2026-11-11');
});

test('rejects a custom adapter date that would roll into a different month', async ({
  page,
}) => {
  const input = await open(page, '?custom');
  await input.fill('00.12.2026');
  await page.keyboard.press('Enter');
  await expect(input).toHaveAttribute('aria-invalid', 'true');
  expect(
    await page.locator('revo-grid').evaluate((grid) => grid.source[0].date),
  ).toBe('2026-11-11');
});

test('opens the calendar directly from the grid cell calendar button', async ({
  page,
}) => {
  await page.goto('/tests/editor.html');
  const cell = page.locator('[data-rgrow="0"][data-rgcol="0"]').first();
  await cell.locator('button.calendar').click();
  await expect(page.locator('.revo-date-dialog')).toBeVisible();
  await page.getByRole('gridcell', { name: /20 November 2026/ }).click();
  await expect(cell.locator('.cell-value-wrapper')).toHaveText('2026-11-20');
  await cell.dblclick();
  await expect(page.locator('.revo-date-input')).toBeFocused();
  await expect(page.locator('.revo-date-dialog')).toBeHidden();
});

test('preserves the first digit when typing starts the edit', async ({
  page,
}) => {
  await page.goto('/tests/editor.html');
  await page.locator('[data-rgrow="0"][data-rgcol="0"]').first().click();
  await page.keyboard.press('2');
  const input = page.locator('.revo-date-input');
  await expect(input).toBeFocused();
  await expect(input).toHaveValue('2___-__-__');
  await page.keyboard.type('0261120');
  await expect(input).toHaveValue('2026-11-20');
});

test('forward Delete crosses the mask separator', async ({ page }) => {
  const input = await open(page);
  await input.fill('2026-11-20');
  await input.evaluate((el: HTMLInputElement) => el.setSelectionRange(4, 4));
  await page.keyboard.press('Delete');
  await expect(input).toHaveValue('2026-_1-20');
});

test('composition keys do not trigger grid navigation or cancellation', async ({
  page,
}) => {
  const input = await open(page);
  for (const key of ['Escape', 'Tab']) {
    await input.dispatchEvent('keydown', { key, code: key, isComposing: true });
    await expect(input).toBeFocused();
  }
  await page.keyboard.press('Escape');
  await expect(input).toHaveCount(0);
});

test('a canceled cell calendar request leaves the next edit keyboard-first', async ({
  page,
}) => {
  await page.goto('/tests/editor.html');
  const grid = page.locator('revo-grid');
  const cell = page.locator('[data-rgrow="0"][data-rgcol="0"]').first();
  await grid.evaluate((el) => {
    el.addEventListener('beforeeditstart', (event) => event.preventDefault(), {
      once: true,
    });
  });
  await cell.locator('button.calendar').click();
  const input = page.locator('.revo-date-input');
  await expect(input).toHaveCount(0);
  // Move off the button so Enter starts a grid edit instead of activating it.
  await cell.click({ position: { x: 20, y: 10 } });
  await page.keyboard.press('Enter');
  await expect(input).toBeFocused();
  await expect(page.locator('.revo-date-dialog')).toBeHidden();
});

test('shows a stored early year without silently changing its century', async ({
  page,
}) => {
  await page.goto('/tests/editor.html');
  const grid = page.locator('revo-grid');
  await grid.evaluate((el) => {
    el.source = [{ date: '0099-01-01', next: 'next' }];
  });
  await page.locator('[data-rgrow="0"][data-rgcol="0"]').first().dblclick();
  const input = page.locator('.revo-date-input');
  await expect(input).toHaveValue('0099-01-01');
  await page.keyboard.press('Escape');
  await expect(input).toHaveCount(0);
  expect(await grid.evaluate((el) => el.source[0].date)).toBe('0099-01-01');
});

test('returning to the input or pressing Escape dismisses the calendar and preserves the draft', async ({
  page,
}) => {
  const input = await open(page, '?localized&bounded');
  await input.fill('2026-11');
  await page.keyboard.press('Alt+ArrowDown');

  const picker = page.getByRole('dialog', { name: 'Datum wählen' });
  await expect(picker).toBeVisible();
  await expect(picker.getByRole('grid')).toHaveCount(1);
  await expect(picker.getByRole('button', { name: 'Schließen' })).toHaveCount(
    0,
  );
  await expect(
    picker.getByRole('gridcell', { name: /13\. November 2026/ }),
  ).toBeDisabled();

  await input.click();
  await expect(picker).toBeHidden();
  await expect(input).toBeFocused();
  await expect(input).toHaveValue('2026-11-__');

  await page.keyboard.press('Alt+ArrowDown');
  await expect(picker).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(picker).toBeHidden();
  await expect(input).toBeFocused();
  await expect(input).toHaveValue('2026-11-__');
  expect(
    await page.locator('revo-grid').evaluate((grid) => grid.source[0].date),
  ).toBe('2026-11-11');
  await input.fill('2026-11-20');
  await page.keyboard.press('Enter');
  await expect(input).toHaveCount(0);
  expect(
    await page.locator('revo-grid').evaluate((grid) => grid.source[0].date),
  ).toBe('2026-11-20');
});

test('the floating editor inherits grid typography and bundles dropdown styles', async ({
  page,
}) => {
  await page.goto('/tests/editor.html');
  const grid = page.locator('revo-grid');
  await grid.evaluate((el) => {
    el.style.fontFamily = 'monospace';
  });
  await page.locator('[data-rgrow="0"][data-rgcol="0"]').first().dblclick();
  const input = page.locator('.revo-date-input');
  await expect(input).toHaveCSS('font-family', 'monospace');

  await page.getByRole('button', { name: 'Choose date' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toHaveCSS('font-family', 'monospace');
  await dialog.getByRole('combobox', { name: 'Choose month' }).click();
  const option = dialog.getByRole('option', { name: 'Nov', exact: true });
  await expect(option).toHaveCSS('list-style-type', 'none');
  await expect(option).toHaveCSS('font-family', 'monospace');
});

test.describe('calendar-first compatibility', () => {
  test.use({ timezoneId: 'Europe/Helsinki' });

  test('retains the adapter, mounting target, form value, and local Date commits', async ({
    page,
  }) => {
    const input = await open(page, '?calendar&custom&asDate&legacy');
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(input).toHaveAttribute('id', 'appointment');
    await expect(input).toHaveValue('11.11.2026');

    const form = page.locator('form#date-form');
    await expect(form.locator('.revo-date-input')).toHaveCount(0);
    await expect(input).toHaveAttribute('form', 'date-form');
    expect(
      await form.evaluate((el) =>
        new FormData(el as HTMLFormElement).get('start-date'),
      ),
    ).toBe('2026-11-11');

    await page.keyboard.press('Escape');
    await expect(input).toBeFocused();
    await expect(
      page.getByRole('button', {
        name: 'Pick day, Current day 11 November 2026',
      }),
    ).toBeVisible();
    await input.fill('20.11.2026');
    await expect(input).toHaveCount(0);
    expect(
      await page
        .locator('revo-grid')
        .evaluate((grid) => grid.source[0].date.toISOString()),
    ).toBe('2026-11-19T22:00:00.000Z');
  });
});

test('default editing accepts a typed date and keeps the calendar available', async ({
  page,
}) => {
  const input = await open(page, '?default');
  await expect(input).toBeFocused();
  await expect(page.locator('.revo-date-dialog')).toBeHidden();
  await input.fill('2026-11-20');
  await page.keyboard.press('Enter');
  await expect(page.locator('revo-grid')).toHaveJSProperty('source', [
    { date: '2026-11-20', next: 'next' },
    { date: '2026-11-12', next: 'row2' },
  ]);
  await page.locator('[data-rgrow="0"][data-rgcol="0"] button').first().click();
  await expect(page.locator('.revo-date-dialog')).toBeVisible();
});

test('date input stays in the grid while its calendar opens outside it', async ({
  page,
}) => {
  const input = await open(page, '?default');
  expect(
    await input.evaluate((el) => Boolean(el.closest('revo-grid revogr-edit'))),
  ).toBe(true);
  await page.locator('.revo-date-toggle').click();
  const dialog = page.locator('.revo-date-dialog');
  await expect(dialog).toBeVisible();
  expect(await dialog.evaluate((el) => Boolean(el.closest('revo-grid')))).toBe(
    false,
  );
  await page.keyboard.press('Escape');
  await expect(input).toBeFocused();
});

test('default date mask inserts separators as digits are typed', async ({
  page,
}) => {
  const input = await open(page, '?default');
  await expect(input).toBeFocused();
  await page.keyboard.type('20261120');
  await expect(input).toHaveValue('2026-11-20');
  await page.keyboard.press('Enter');
  await expect(
    page.locator('[data-rgrow="0"][data-rgcol="0"]').first(),
  ).toContainText('2026-11-20');
});

test('date masking can be disabled explicitly', async ({ page }) => {
  const input = await open(page, '?noMask');
  await expect(input).toBeFocused();
  await page.keyboard.type('20261120');
  await expect(input).toHaveValue('20261120');
  await page.keyboard.press('Enter');
  await expect(input).toHaveAttribute('aria-invalid', 'true');
});

test('date mask edits individual parts without shifting the other parts', async ({
  page,
}) => {
  const input = await open(page);
  await expect(input).toHaveValue('2026-11-11');
  await page.keyboard.press('ArrowRight');
  expect(
    await input.evaluate((el: HTMLInputElement) => [
      el.selectionStart,
      el.selectionEnd,
    ]),
  ).toEqual([5, 7]);
  await page.keyboard.type('12');
  await expect(input).toHaveValue('2026-12-11');
  await page.keyboard.press('ArrowRight');
  expect(
    await input.evaluate((el: HTMLInputElement) => [
      el.selectionStart,
      el.selectionEnd,
    ]),
  ).toEqual([8, 10]);
  await page.keyboard.type('25');
  await expect(input).toHaveValue('2026-12-25');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Backspace');
  await expect(input).toHaveValue('2026-__-25');
  await page.keyboard.type('10');
  await page.keyboard.press('Enter');
  await expect
    .poll(() =>
      page.locator('revo-grid').evaluate((el: any) => el.source[0].date),
    )
    .toBe('2026-10-25');
});

test('month-first mask replaces individual date parts and opens the edited date', async ({
  page,
}) => {
  const input = await open(page, '?monthFirst');
  await expect(input).toHaveValue('11/11/2026');
  expect(
    await input.evaluate((el: HTMLInputElement) => [
      el.selectionStart,
      el.selectionEnd,
    ]),
  ).toEqual([0, 2]);
  await page.keyboard.type('12');
  await expect(input).toHaveValue('12/11/2026');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.type('25');
  await expect(input).toHaveValue('12/25/2026');
  await page.locator('.revo-date-toggle').click();
  await expect(page.getByRole('grid', { name: /December 2026/ })).toBeVisible();
  await page.getByRole('gridcell', { name: /25 December 2026/ }).click();
  await expect
    .poll(() =>
      page.locator('revo-grid').evaluate((el: any) => el.source[0].date),
    )
    .toBe('2026-12-25');
});

test('calendar does not block interaction with controls outside the grid', async ({
  page,
}) => {
  const input = await open(page);
  await page.locator('.revo-date-toggle').click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page
    .getByRole('button', { name: 'Outside action' })
    .click({ timeout: 2000 });
  await expect(page.getByRole('button', { name: 'Clicked' })).toBeFocused();
  await expect(page.getByRole('dialog')).toBeHidden();
  expect(
    await page.locator('revo-grid').evaluate((el: any) => el.source[0].date),
  ).toBe('2026-11-11');
});

for (const [query, initial, edited] of [
  ['slashMonth', '11/11/2026', '12/25/2026'],
  ['slashDay', '11/11/2026', '25/12/2026'],
] as const) {
  test(`${query} mask parses without a custom adapter`, async ({ page }) => {
    const input = await open(page, `?${query}`);
    await expect(input).toHaveValue(initial);
    await page.keyboard.press('Enter');
    await expect(input).toHaveCount(0);
    await page.locator('[data-rgrow="0"][data-rgcol="0"]').first().dblclick();
    await input.fill(edited);
    await page.locator('.revo-date-toggle').click();
    await expect(
      page.getByRole('grid', { name: /December 2026/ }),
    ).toBeVisible();
    await page.getByRole('gridcell', { name: /25 December 2026/ }).click();
    await expect
      .poll(() =>
        page.locator('revo-grid').evaluate((el: any) => el.source[0].date),
      )
      .toBe('2026-12-25');
  });
}

test('appendTo associates the date with a form that has no id', async ({
  page,
}) => {
  const input = await open(page, '?calendar&legacy&noFormId');
  const form = page.locator('form');
  expect(
    await form.evaluate((el) =>
      new FormData(el as HTMLFormElement).get('start-date'),
    ),
  ).toBe('2026-11-11');
  await page.keyboard.press('Escape');
  await input.press('Escape');
  await expect(form.locator('input[name="start-date"]')).toHaveCount(0);
});
