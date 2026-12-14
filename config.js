/**
 * Host-based configuration, loaded before consent-v2.js, app-v2.js and admin-v2.js.
 *
 * aizdenka.com (and www) keep the production API and Supabase project exactly as before.
 * Any other host is the private staging preview: it talks to the API on its own origin and
 * to the separate staging Supabase project, and loads no Google or Meta measurement.
 * The anon key below is a public client key, like the production one.
 */
(function () {
  'use strict';

  var PRODUCTION_HOSTS = ['aizdenka.com', 'www.aizdenka.com'];
  var isProduction = PRODUCTION_HOSTS.indexOf(window.location.hostname) !== -1;

  window.AIZ_CONFIG = Object.freeze(isProduction ? {
    production: true,
    apiBase: 'https://ai-api-amber.vercel.app',
    supabaseUrl: 'https://dmtxfbzfbikynklkvjnw.supabase.co',
    supabaseAnonKey: 'sb_publishable_eOjnyehEY92gd_u6XhQZqA_7qJLWtT-',
  } : {
    production: false,
    apiBase: window.location.origin,
    supabaseUrl: 'https://cewaqtpfoaciynrwbuux.supabase.co',
    supabaseAnonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNld2FxdHBmb2FjaXlucndidXV4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY3NTQ5MDEsImV4cCI6MjExMjMzMDkwMX0.9R-kwp8KXLpNNc1ihJu0FXZfnusVpLe5Z2YtKnGzrE0',
  });
})();
