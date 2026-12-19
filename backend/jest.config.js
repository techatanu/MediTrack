const common = {
  testEnvironment: 'node',
  transform: {},
  globalSetup: '<rootDir>/tests/global-setup.js',
};

export default {
  testTimeout: 20_000, // the rate-limit tests hash dozens of passwords, beside other suites
  projects: [
    {
      ...common,
      displayName: 'v1',
      setupFiles: ['<rootDir>/tests/setup-env.js'],
      testMatch: ['<rootDir>/tests/**/*.test.js'],
      testPathIgnorePatterns: ['recordsV2', 'profiles', 'directUploads', 'shares', 'jobs', 'findings'],
    },
    {
      // The tests that touch reports, again with DATA_MODEL=v2.
      ...common,
      displayName: 'v2',
      setupFiles: ['<rootDir>/tests/setup-env.js', '<rootDir>/tests/setup-v2.js'],
      testMatch: ['<rootDir>/tests/{access,doctors,indexes,reports,uploads,recordsV2,profiles,directUploads,shares,account,malwareScan,jobs,findings}.test.js'],
    },
  ],
};
