import { ImageResponse } from "next/og";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          background: "#1a2340",
        }}
      >
        <div
          style={{
            fontSize: 120,
            fontWeight: 700,
            color: "#c9983f",
            fontFamily: "sans-serif",
            letterSpacing: -2,
          }}
        >
          Tracle
        </div>
        <div
          style={{
            fontSize: 32,
            color: "#e6d3a8",
            fontFamily: "sans-serif",
            marginTop: 12,
          }}
        >
          Partage ton portefeuille avec ton cercle
        </div>
      </div>
    ),
    { ...size }
  );
}
