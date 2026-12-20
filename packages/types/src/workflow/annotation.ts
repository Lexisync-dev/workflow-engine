export type AnnotationColor = "amber" | "mint" | "sky" | "rose" | "violet";
export type CanvasAnnotation = {
  id: string;
  color: AnnotationColor;
} & (
  | {
      type: "note";
      text: string;
      x: number;
      y: number;
      width: number;
      height: number;
    }
  | { type: "group"; title: string; nodeIds: string[] }
);
