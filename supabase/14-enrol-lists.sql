-- DEBONE Digital Hub: the list of names for group and agent enrolment bookings.
-- Run this ONCE in the Supabase SQL editor, after 13-enrol-bookings.sql. Safe to run twice and never deletes data.
-- Until it is run, single bookings work as before.

alter table enrol_bookings add column if not exists persons text;   -- JSON list: name, phone, note
