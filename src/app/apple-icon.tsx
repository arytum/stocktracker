import { ImageResponse } from "next/og";

// Home-screen icon for iPhone/iPad (they need a PNG, not the SVG tab icon).
export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#5b9dff",
        }}
      >
        <svg width="132" height="132" viewBox="0 0 24 24">
          <path
            d="M5 15.5 9.5 11l3 3L19 7.5"
            fill="none"
            stroke="#0a0d13"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
    ),
    size,
  );
}
