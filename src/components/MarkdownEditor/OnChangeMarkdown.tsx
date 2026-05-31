import { useCallback } from "react";
import { useHelpers, useDocChanged } from "@remirror/react";

export const OnChangeMarkdown = ({
  persistMarkdown,
}: {
  persistMarkdown: (markdown: string) => void | undefined;
}) => {
  const { getMarkdown } = useHelpers();

  useDocChanged(
    useCallback(
      ({ state }) => {
        persistMarkdown(getMarkdown(state));
      },
      [getMarkdown, persistMarkdown]
    )
  );

  return null;
};
