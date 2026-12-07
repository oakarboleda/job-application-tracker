/** @type {import('stylelint').Config} */
export default {
  extends: ["stylelint-config-standard"],
  ignoreFiles: ["dist/**", "node_modules/**"],
  rules: {
    // Single shared stylesheet uses intentional later overrides.
    "no-descending-specificity": null,
  },
};
