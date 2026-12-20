import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Results } from "../app/builder/Results";
import { QueryProvider } from "../components/QueryProvider";

export function renderResults(props) {
  return renderToStaticMarkup(
    createElement(QueryProvider, null, createElement(Results, props)),
  );
}
