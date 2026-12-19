if (process.env.NEXT_PUBLIC_MSW_ENABLED === "true") {
  void import("./__mocks__/msw/browser").then(({ worker }) =>
    worker.start({ onUnhandledRequest: "bypass" }),
  );
}
