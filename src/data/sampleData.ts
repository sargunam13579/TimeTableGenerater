import { AppState, CollegeSettings } from '../types/timetable';

export const EMPTY_SETTINGS: CollegeSettings = {
  collegeCode: '',
  collegeName: '',
  days: [],
  periods: [],
  breakAfterPeriods: [],
  lunchAfterPeriod: null,
};

export const EMPTY_STATE: AppState = {
  settings: EMPTY_SETTINGS,
  rooms: [],
  sections: [],
  faculty: [],
  subjects: [],
  allocations: [],
  entries: [],
};
