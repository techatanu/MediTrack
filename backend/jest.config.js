const common = {
  testEnvironment: 'node',
  transform: {},
  globalSetup: '<rootDir>/tests/global-setup.js',
};

export default {
  projects: [
    {
      ...common,
      displayName: 'v1',
      setupFiles: ['<rootDir>/tests/setup-env.js'],
      testMatch: ['<rootDir>/tests/**/*.test.js'],
      testPathIgnorePatterns: ['recordsV2'],
    },
    {
      // The tests that touch reports, again with DATA_MODEL=v2.
      ...common,
      displayName: 'v2',
      setupFiles: ['<rootDir>/tests/setup-env.js', '<rootDir>/tests/setup-v2.js'],
      testMatch: ['<rootDir>/tests/{access,doctors,indexes,reports,uploads,recordsV2}.test.js'],
    },
  ],
};
