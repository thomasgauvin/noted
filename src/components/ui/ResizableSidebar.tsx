import React, { useRef, useEffect } from "react";

const ResizableSidebar = ({
  children,
  minWidth,
  maxWidth,
  width,
  setWidth,
  hidden,
  style
} : {
  children: React.ReactNode,
  minWidth: number,
  maxWidth: number,
  width: number,
  setWidth: (fn: any) => void,
  hidden?: boolean,
  style?: React.CSSProperties
}) => {
  void width;
  //resizing sidebar
  const isResized = useRef(false);

  useEffect(() => {
    window.addEventListener("mousemove", (e) => {
      if (!isResized.current) {
        return;
      }

      setWidth((previousWidth: number) => {
        const newWidth = previousWidth + e.movementX / 2;

        const isWidthInRange = newWidth >= minWidth && newWidth <= maxWidth;

        return isWidthInRange ? newWidth : previousWidth;
      });
    });

    window.addEventListener("mouseup", () => {
      isResized.current = false;
    });
  }, []);


  return (
    <div
      className={`md:static fixed z-40 h-full flex flex-1 min-w-[250px] ${
        hidden ? "hidden" : ""
      }`}
      style={style}
    >
      {children}
      <div
        //draggable divider
        onMouseDown={() => {
          isResized.current = true;
        }}
        className="w-2 -ml-1 cursor-col-resize bg-transparent transition-colors duration-150 ease-out hover:bg-zinc-200/70"
      ></div>
    </div>
  );
};

export default ResizableSidebar;
