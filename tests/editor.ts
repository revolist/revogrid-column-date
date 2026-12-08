import { defineCustomElements } from '@revolist/revogrid/loader';
import DateColumn from '../lib';
void defineCustomElements();
const grid = document.querySelector('revo-grid')!;
const params = new URLSearchParams(location.search);
const legacyForm = document.createElement('form');
if (!params.has('noFormId')) legacyForm.id = 'date-form';
if (params.has('legacy')) document.body.append(legacyForm);
grid.columnTypes = { date: new DateColumn() };
grid.columns = [
  {
    prop: 'date',
    size: 260,
    columnType: 'date',
    ...(params.has('calendar')
      ? { openCalendarOnEdit: true }
      : params.has('default')
        ? {}
        : {
            openCalendarOnEdit: false,
            selectOnFocus: true,
            inputMask: params.has('noMask') ? false : 'YYYY-MM-DD',
          }),
    ...(params.has('bounded')
      ? {
          min: '2026-11-01',
          max: '2026-11-30',
          isDateDisabled: (d: Date) => d.getDate() === 13,
        }
      : {}),
    ...(params.has('custom')
      ? {
          inputMask: undefined,
          dateAdapter: {
            parse: (
              text: string,
              create: (y: string, m: string, d: string) => Date,
            ) => {
              const parts = text.split('.');
              return parts.length === 3
                ? create(parts[2], parts[1], parts[0])
                : undefined;
            },
            format: (date: Date) =>
              `${String(date.getDate()).padStart(2, '0')}.${String(date.getMonth() + 1).padStart(2, '0')}.${date.getFullYear()}`,
          },
        }
      : {}),
    ...(params.has('mask') ? { inputMask: 'YYYY-MM-DD' } : {}),
    ...(params.has('slashMonth') ? { inputMask: 'MM/DD/YYYY' } : {}),
    ...(params.has('slashDay') ? { inputMask: 'DD/MM/YYYY' } : {}),
    ...(params.has('monthFirst')
      ? {
          inputMask: 'MM/DD/YYYY',
          dateAdapter: {
            parse: (
              text: string,
              create: (y: string, m: string, d: string) => Date,
            ) => {
              const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text);
              return match ? create(match[3], match[1], match[2]) : undefined;
            },
            format: (date: Date) =>
              `${date.getMonth() + 1}/${date.getDate()}/${date.getFullYear()}`,
          },
        }
      : {}),
    ...(params.has('asDate') ? { valueAsDate: true } : {}),
    ...(params.has('legacy')
      ? {
          appendTo: legacyForm,
          identifier: 'appointment',
          name: 'start-date',
          localization: {
            locale: 'en-GB',
            buttonLabel: 'Pick day',
            selectedDateMessage: 'Current day',
          },
        }
      : {}),
    ...(params.has('localized')
      ? {
          localization: {
            locale: 'de-DE',
            calendarHeading: 'Datum wählen',
            closeLabel: 'Schließen',
          },
        }
      : {}),
  },
  { prop: 'next', size: 160 },
];
grid.source = [
  {
    date: params.has('asDate')
      ? new Date('2026-11-11T00:00:00Z')
      : '2026-11-11',
    next: 'next',
  },
  { date: '2026-11-12', next: 'row2' },
];
