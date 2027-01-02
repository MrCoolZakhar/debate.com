// The Applications page's list read (organiser Applications and Team Applications).
// One string, read by ApplicationsView directly and by /api/applications-list, the
// same-origin fallback for organisers whose network drops requests to the database
// host (OAKMUN, 9 Dec 2026). RLS decides the rows either way.
export const APPLICATIONS_LIST_SELECT = `
          id, user_id, invited_email, invited_name, role, status, is_head_delegate, experience_level,
          experience_entries,
          payment_status, submitted_at, checked_in_at, organizer_note, resubmitted_at, rejection_count, custom_answers, aid_custom_answers, pay_reminders_sent,
          assigned_committee_id, assigned_country_code, assigned_country_name,
          self_paid, attending, pledge_type, spots_pledged, pledge_confirmed_at, society_id,
          aid_requested, aid_statement, aid_status, aid_requested_amount, fee_waiver_source,
          traffic_source, traffic_detail,
          assigned_committee:conference_committees!assigned_committee_id (name, abbreviation, topics, logo_url),
          profiles (display_name, email, avatar_url, nationality, date_of_birth, mun_experience_level),
          societies (name, city, country_code, logo_url, expected_size),
          application_preferences (
            preference_order, conference_committee_id, country_code, country_name,
            conference_committees (name, abbreviation, logo_url)
          )
        `;
