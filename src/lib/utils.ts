import { createCn } from "cn/config";

/**
 * Class merging aware of the Cobalt type scale (globals.css `--text-*`).
 * Without this, `text-dense`/`text-body` look like text colors and silently
 * drop color classes such as `text-primary-foreground` on the same element.
 */
export const cn = createCn({
  extend: {
    classGroups: {
      "font-size": [
        {
          text: [
            "title",
            "section",
            "body",
            "dense",
            "meta",
            "metric",
            "display",
          ],
        },
      ],
    },
  },
});
