import * as t from "react/jsx-runtime";
import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";
const l = { P: (...x) => twMerge(clsx(x)) };
    let h = "#FFBD43",
      d = Array.from({ length: 8 }, (e, t) => {
        let a = (t * Math.PI) / 4 - Math.PI / 2,
          o = (e) =>
            [8.884 + Math.cos(a) * e, 8.909 + Math.sin(a) * e].map(
              (e) => Math.round(1e3 * e) / 1e3,
            );
        return [...o(6.85), ...o(8)];
      }),
      p = [
        "M5.3062 18.4773C5.10643 18.2075 4.99956 17.8801 5.00164 17.5444L5.00733 16.6249C5.00821 16.4813 5.14678 16.3787 5.28445 16.4198L6.16555 16.6827C6.48727 16.7787 6.76916 16.9764 6.96894 17.2462L7.2767 17.6619C7.61664 18.1211 7.52001 18.7689 7.06086 19.1088C6.6017 19.4488 5.95391 19.3521 5.61396 18.893L5.3062 18.4773Z",
        "M10.1285 18.7546C9.92869 18.4848 9.82182 18.1575 9.8239 17.8218L9.82959 16.9023C9.83048 16.7586 9.96904 16.656 10.1067 16.6971L10.9878 16.96C11.3095 17.056 11.5914 17.2538 11.7912 17.5236L12.099 17.9393C12.4389 18.3984 12.3423 19.0462 11.8831 19.3862C11.424 19.7261 10.7762 19.6295 10.4362 19.1703L10.1285 18.7546Z",
        "M8.12846 21.7546C7.92869 21.4848 7.82182 21.1575 7.8239 20.8218L7.82959 19.9023C7.83048 19.7586 7.96904 19.656 8.10671 19.6971L8.98782 19.96C9.30953 20.056 9.59143 20.2538 9.7912 20.5236L10.099 20.9393C10.4389 21.3984 10.3423 22.0462 9.88312 22.3862C9.42397 22.7261 8.77617 22.6295 8.43623 22.1703L8.12846 21.7546Z",
        "M13.1285 21.7546C12.9287 21.4848 12.8218 21.1575 12.8239 20.8218L12.8296 19.9023C12.8305 19.7586 12.969 19.656 13.1067 19.6971L13.9878 19.96C14.3095 20.056 14.5914 20.2538 14.7912 20.5236L15.099 20.9393C15.4389 21.3984 15.3423 22.0462 14.8831 22.3862C14.424 22.7261 13.7762 22.6295 13.4362 22.1703L13.1285 21.7546Z",
        "M15.1285 18.7546C14.9287 18.4848 14.8218 18.1575 14.8239 17.8218L14.8296 16.9023C14.8305 16.7586 14.969 16.656 15.1067 16.6971L15.9878 16.96C16.3095 17.056 16.5914 17.2538 16.7912 17.5236L17.099 17.9393C17.4389 18.3984 17.3423 19.0462 16.8831 19.3862C16.424 19.7261 15.7762 19.6295 15.4362 19.1703L15.1285 18.7546Z",
      ];
    function u({ x: e, y: a }) {
      return (0, t.jsxs)("g", {
        transform: `translate(${e} ${a})`,
        children: [
          (0, t.jsx)("circle", {
            cx: "8.884",
            cy: "8.909",
            r: "4.95",
            fill: h,
          }),
          d.map(([e, a, o, i]) =>
            (0, t.jsx)(
              "line",
              {
                x1: e,
                y1: a,
                x2: o,
                y2: i,
                stroke: h,
                strokeWidth: 1.8,
                strokeLinecap: "round",
              },
              `${e},${a}`,
            ),
          ),
        ],
      });
    }
    function f() {
      return (0, t.jsxs)(t.Fragment, {
        children: [
          (0, t.jsx)("circle", { cx: "8", cy: "7", r: "5", fill: "white" }),
          (0, t.jsx)("circle", {
            cx: "13.5",
            cy: "5.5",
            r: "5.5",
            fill: "white",
          }),
          (0, t.jsx)("rect", {
            y: "7",
            width: "22",
            height: "8",
            rx: "4",
            fill: "white",
          }),
        ],
      });
    }
    let m = [
      [6.2, 17.6],
      [11, 17.9],
      [16, 17.9],
      [8.9, 21.2],
      [13.9, 21.2],
    ].map(([e, t]) =>
      [90, 30, 150]
        .map((a) => {
          let o = (o) =>
            [
              e + o * Math.cos((a * Math.PI) / 180) * 1.7,
              t + o * Math.sin((a * Math.PI) / 180) * 1.7,
            ]
              .map((e) => Math.round(1e3 * e) / 1e3)
              .join(" ");
          return `M${o(-1)}L${o(1)}`;
        })
        .join(""),
    );
    function x({ condition: e, className: a }) {
      return (0, t.jsxs)("svg", {
        width: "22",
        height: "23",
        viewBox: "0 0 22 23",
        fill: "none",
        overflow: "visible",
        "aria-hidden": !0,
        className: (0, l.P)("block shrink-0", a),
        children: [
          "sunny" === e && (0, t.jsx)(u, { x: -1.39, y: -0.41 }),
          "partly-cloudy" === e &&
            (0, t.jsxs)(t.Fragment, {
              children: [
                (0, t.jsx)(u, { x: 10.61, y: -5.41 }),
                (0, t.jsx)(f, {}),
              ],
            }),
          "cloudy" === e && (0, t.jsx)(f, {}),
          "rain" === e &&
            (0, t.jsxs)(t.Fragment, {
              children: [
                p.map((e) => (0, t.jsx)("path", { d: e, fill: "#5FD5FF" }, e)),
                (0, t.jsx)(f, {}),
              ],
            }),
          "storm" === e &&
            (0, t.jsxs)(t.Fragment, {
              children: [
                (0, t.jsx)("path", {
                  d: "M12.4 11.5 7.9 18.1h3.2l-1.6 4.9 5.6-7.3h-3.3l2.1-4.2h-1.5Z",
                  fill: h,
                }),
                (0, t.jsx)(f, {}),
              ],
            }),
          "snow" === e &&
            (0, t.jsxs)(t.Fragment, {
              children: [
                m.map((e) =>
                  (0, t.jsx)(
                    "path",
                    {
                      d: e,
                      stroke: "#DDF4FF",
                      strokeWidth: 0.8,
                      strokeLinecap: "round",
                    },
                    e,
                  ),
                ),
                (0, t.jsx)(f, {}),
              ],
            }),
          "fog" === e &&
            (0, t.jsxs)(t.Fragment, {
              children: [
                (0, t.jsx)(f, {}),
                (0, t.jsx)("path", {
                  d: "M3 18.5h16M6 22h11",
                  stroke: "white",
                  strokeOpacity: 0.7,
                  strokeWidth: 1.8,
                  strokeLinecap: "round",
                }),
              ],
            }),
        ],
      });
    }
export { x as WeatherIcon };
