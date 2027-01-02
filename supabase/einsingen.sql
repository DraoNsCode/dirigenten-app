-- Einsingen je Probe. In der Datenbank ausgeführt am 02.01.2027 (Migration „einsingen_je_probe“), hier zum Nachlesen.
--
-- Ein Plan je Probe, den alle Dirigenten sehen, und der Abgleich zwischen Handy (Pult) und Laptop (Leinwand) beim Vorführen.

begin;

-- ---------- Plan ----------
-- Eine Zeile je Probe. „einheiten“ sind die Übungen in der Reihenfolge der Folien, jeweils „familie/einheit“ wie in
-- dirigenten-inhalt.json (z. B. „dreiklang/grund“). Die Inhalte selbst stehen nicht in der Datenbank.
create table public.einsingen (
  datum date primary key,
  einheiten text[] not null default '{}',
  constraint einsingen_hoechstens check (cardinality(einheiten) <= 100)
);
comment on table public.einsingen is 'Einsingen je Probe: Übungen in der Reihenfolge der Folien';

alter table public.einsingen enable row level security;
revoke all on public.einsingen from anon, authenticated;
-- Kein Löschen: Ein geleerter Plan bleibt als leere Liste stehen
grant select, insert, update on public.einsingen to authenticated;

create policy "Angemeldete lesen das Einsingen" on public.einsingen
  for select to authenticated using ((select auth.uid()) is not null);
create policy "Angemeldete planen das Einsingen" on public.einsingen
  for insert to authenticated with check ((select auth.uid()) is not null);
create policy "Angemeldete ändern das Einsingen" on public.einsingen
  for update to authenticated using ((select auth.uid()) is not null) with check ((select auth.uid()) is not null);

-- ---------- Vorführen ----------
-- Handy und Laptop schicken einander über den Kanal „einsingen:JJJJ-MM-TT“, welche Übung gerade dran ist (Supabase Realtime,
-- Broadcast, privater Kanal). Gespeichert wird davon nichts. Ohne diese Regeln lässt der Server niemanden in den Kanal.
create policy "Angemeldete empfangen beim Einsingen" on realtime.messages
  for select to authenticated
  using ((select realtime.topic()) like 'einsingen:%' and realtime.messages.extension = 'broadcast');
create policy "Angemeldete senden beim Einsingen" on realtime.messages
  for insert to authenticated
  with check ((select realtime.topic()) like 'einsingen:%' and realtime.messages.extension = 'broadcast');

commit;
