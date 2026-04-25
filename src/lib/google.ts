export type GoogleRuntimeConfig = {
  spreadsheetId?: string;
  clientId?: string;
  clientSecret?: string;
  driveTicketsFolderId?: string;
};

export function getGoogleRuntimeConfig(): GoogleRuntimeConfig {
  return {
    spreadsheetId: process.env.GOOGLE_SHEETS_ID,
    clientId: process.env.GOOGLE_CLIENT_ID,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    driveTicketsFolderId: process.env.GOOGLE_DRIVE_TICKETS_FOLDER_ID,
  };
}

export function assertGoogleConfigured(config = getGoogleRuntimeConfig()) {
  const missing = Object.entries(config)
    .filter(([, value]) => !value)
    .map(([key]) => key);

  return {
    configured: missing.length === 0,
    missing,
  };
}
