import { ImageResponse } from "next/og";

export const size = { width: 64, height: 64 };
export const contentType = "image/png";

export default function Icon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#1a2340",
          borderRadius: 12,
        }}
      >
        <span
          style={{
            fontSize: 42,
            fontWeight: 700,
            color: "#c9983f",
            fontFamily: "sans-serif",
          }}
        >
          T
        </span>
      </div>
    ),
    { ...size }
  );
}
