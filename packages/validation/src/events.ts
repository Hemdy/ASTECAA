import type { EventInput, EventStatus } from '@astec/types';
import { isRecord, type ValidationIssue, type ValidationResult } from './common.js';

const eventStatuses: readonly EventStatus[] = [
  'draft',
  'published',
  'scheduled',
  'archived',
];

export function validateEventInput(value: unknown): ValidationResult<EventInput> {
  if (!isRecord(value)) {
    return { success: false, issues: [{ path: '', message: 'Expected an object.' }] };
  }

  const title = boundedString(value.title, 'title', 180, true);
  const subtitle = boundedString(value.subtitle, 'subtitle', 300);
  const description = boundedString(value.description, 'description', 2000);
  const longDescription = boundedString(value.longDescription, 'longDescription', 20000);
  const date = boundedString(value.date, 'date', 10, true);
  const endDate = optionalDate(value.endDate, 'endDate');
  const time = boundedString(value.time, 'time', 120);
  const venue = boundedString(value.venue, 'venue', 300);
  const city = boundedString(value.city, 'city', 160);
  const category = boundedString(value.category, 'category', 120);
  const poster = boundedString(value.poster, 'poster', 2000);
  const banner = boundedString(value.banner, 'banner', 2000);
  const organizer = boundedString(value.organizer, 'organizer', 180);
  const organizerRole = boundedString(value.organizerRole, 'organizerRole', 180);
  const organizerPhoto = boundedString(value.organizerPhoto, 'organizerPhoto', 2000);
  const capacity =
    value.capacity === undefined || value.capacity === null || value.capacity === ''
      ? 200
      : typeof value.capacity === 'number' &&
    Number.isInteger(value.capacity) &&
    value.capacity > 0 &&
    value.capacity <= 1000000
      ? value.capacity
      : null;
  const status =
    value.status === undefined
      ? 'draft'
      : typeof value.status === 'string' && eventStatuses.includes(value.status as EventStatus)
      ? value.status as EventStatus
      : null;
  const featured = value.featured === undefined ? false : typeof value.featured === 'boolean' ? value.featured : null;
  const gallery = stringArray(value.gallery, 'gallery', 40, 2000);
  const tags = stringArray(value.tags, 'tags', 40, 80);
  const issues: ValidationIssue[] = [];

  if (!title.success) issues.push(...title.issues);
  if (!subtitle.success) issues.push(...subtitle.issues);
  if (!description.success) issues.push(...description.issues);
  if (!longDescription.success) issues.push(...longDescription.issues);
  if (!date.success) issues.push(...date.issues);
  if (!endDate.success) issues.push(...endDate.issues);
  if (endDate.success && !endDate.data) {
    issues.push({ path: 'endDate', message: 'End date is required.' });
  }
  if (date.success && date.data && !isDate(date.data)) {
    issues.push({ path: 'date', message: 'Enter a valid start date.' });
  }
  if (endDate.success && endDate.data && !isDate(endDate.data)) {
    issues.push({ path: 'endDate', message: 'Enter a valid end date.' });
  }
  if (date.success && endDate.success && isDate(date.data) && isDate(endDate.data) && endDate.data < date.data) {
    issues.push({ path: 'endDate', message: 'End date must be on or after the start date.' });
  }
  if (!time.success) issues.push(...time.issues);
  if (!venue.success) issues.push(...venue.issues);
  if (!city.success) issues.push(...city.issues);
  if (!category.success) issues.push(...category.issues);
  if (!poster.success) issues.push(...poster.issues);
  if (!banner.success) issues.push(...banner.issues);
  if (!organizer.success) issues.push(...organizer.issues);
  if (!organizerRole.success) issues.push(...organizerRole.issues);
  if (!organizerPhoto.success) issues.push(...organizerPhoto.issues);
  if (capacity === null) {
    issues.push({ path: 'capacity', message: 'Enter a whole number between 1 and 1,000,000.' });
  }
  if (status === null) issues.push({ path: 'status', message: 'Choose a valid event status.' });
  if (featured === null) issues.push({ path: 'featured', message: 'Choose whether the event is featured.' });
  if (!gallery.success) issues.push(...gallery.issues);
  if (!tags.success) issues.push(...tags.issues);

  if (
    !title.success || !subtitle.success || !description.success ||
    !longDescription.success || !date.success || !endDate.success || !endDate.data ||
    !time.success || !venue.success || !city.success || !category.success ||
    !poster.success || !banner.success || !organizer.success ||
    !organizerRole.success || !organizerPhoto.success || capacity === null ||
    status === null || featured === null || !gallery.success ||
    !tags.success || !isDate(date.data) || !isDate(endDate.data) ||
    (endDate.data && (!isDate(endDate.data) || endDate.data < date.data))
  ) {
    return { success: false, issues };
  }

  return {
    success: true,
    data: {
      title: title.data,
      subtitle: subtitle.data,
      description: description.data,
      longDescription: longDescription.data,
      date: date.data,
      endDate: endDate.data,
      time: time.data,
      venue: venue.data,
      city: city.data,
      category: category.data,
      poster: poster.data,
      banner: banner.data,
      gallery: gallery.data,
      organizer: organizer.data,
      organizerRole: organizerRole.data,
      organizerPhoto: organizerPhoto.data,
      capacity,
      tags: tags.data,
      status,
      featured,
    },
  };
}

function boundedString(
  value: unknown,
  path: string,
  maxLength: number,
  required = false
): ValidationResult<string> {
  if (value === undefined && !required) {
    return { success: true, data: '' };
  }
  if (typeof value !== 'string' || (required && !value.trim())) {
    return {
      success: false,
      issues: [{ path, message: required ? 'This field is required.' : 'Enter a valid value.' }],
    };
  }
  if (value.length > maxLength) {
    return {
      success: false,
      issues: [{ path, message: `Must be no more than ${maxLength} characters.` }],
    };
  }
  return { success: true, data: value.trim() };
}

function optionalDate(value: unknown, path: string): ValidationResult<string> {
  if (value === undefined || value === null || value === '') {
    return { success: true, data: '' };
  }
  return boundedString(value, path, 10, true);
}

function stringArray(
  value: unknown,
  path: string,
  maxItems: number,
  maxLength: number
): ValidationResult<string[]> {
  if (
    value === undefined ||
    (Array.isArray(value) &&
      value.length <= maxItems &&
      value.every((item) => typeof item === 'string' && item.trim().length <= maxLength))
  ) {
    return {
      success: true,
      data: Array.isArray(value) ? value.map((item) => item.trim()).filter(Boolean) : [],
    };
  }
  return { success: false, issues: [{ path, message: 'Invalid string list.' }] };
}

function isDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
}
