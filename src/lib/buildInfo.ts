/** Which build is running, so a bug report can be traced to exact code. */
export const buildInfo = {
  version: __APP_VERSION__,
  commit: __GIT_COMMIT__,
} as const;
