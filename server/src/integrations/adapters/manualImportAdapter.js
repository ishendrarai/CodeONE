/**
 * src/integrations/adapters/manualImportAdapter.js
 * Layer: Integrations / Adapters
 * Responsibility: Safe fallback adapter for platforms whose Terms of Service restrict automated scraping
 *                 (e.g., LeetCode, CodeChef), allowing users to upload JSON or CSV in the CodeONE import format.
 * Interaction: Parses files before submissionService begins a database transaction.
 */

const PlatformAdapter = require('./PlatformAdapter');
const parseManualImport = require('./manualImportParser');

class ManualImportAdapter extends PlatformAdapter {
  constructor() {
    super('manual_import');
  }

  capabilities() {
    return {
      profile: false,
      ownershipChallenge: false,
      submissions: true,
      ratingHistory: false,
      contests: false,
      verification: true,
      partialData: true,
    };
  }

  async verifyOwnership(handle, challengeCode) {
    void challengeCode;
    // Verified by ownership of authenticated CodeONE user account
    return { verified: true, canonicalHandle: this.normalizeHandle(handle) };
  }

  async parseExportFile(fileBuffer, format, platform) {
    return parseManualImport(fileBuffer, format, platform);
  }
}

module.exports = ManualImportAdapter;

