# DANRENS HVAC Calculators

Free, open-source engineering calculators for HVAC water-side and damper-side
sizing, maintained by **DANRENS (Quanzhou) Intelligent Equipment Co., Ltd** —
a China-based OEM/ODM manufacturer of FCU thermostats, electric valves,
dampers, actuators, sensors and HVAC controls.

Live versions (always up to date, no setup needed):

| Tool | Live version | What it does |
|---|---|---|
| **Damper Actuator Torque Calculator** | [danrens.com/damper-actuator-torque-calculator](https://www.danrens.com/damper-actuator-torque-calculator/) | Sizes actuator torque (Nm / in-lb) for rectangular multi-blade dampers from dimensions, blade arrangement, seal type and design pressure — and recommends the next standard actuator rating. |
| **Fan Coil Flow & ΔT Calculator** | [danrens.com/fcu-flow-calculator](https://www.danrens.com/fcu-flow-calculator/) | Converts between coil heat load (kW / RT / BTU/h), water flow (m³/h / L/s / GPM) and supply–return ΔT for fan coil units and AHU coils. |
| **Control Valve Sizing Calculator (Cv / Kv)** | [danrens.com/valve-cv-calculator](https://www.danrens.com/valve-cv-calculator/) | Finds the Kv or Cv a control valve needs from flow and pressure drop — or derives flow from coil heat load and water ΔT — and suggests the next standard Kv. |

Each folder contains a standalone `index.html` you can open locally in any
browser — no build step, no dependencies, no network calls. The same code
powers the live tools on danrens.com.

## Running locally

```bash
git clone https://github.com/<owner>/danrens-hvac-calculators.git
cd danrens-hvac-calculators
# then open any calculator's index.html in a browser
```

Or serve the folder:

```bash
python3 -m http.server 8080
# http://localhost:8080/damper-actuator-torque-calculator/
```

## Formulas & sources

- **Damper torque loading factors**: the four-way table (opposed / parallel
  blade × with / without low-leakage seals, at three pressure classes)
  published in actuator manufacturers' damper-actuator selection guides, e.g.
  Siemens document A6V12077765. Final selection must follow the damper
  maker's data. Round/VAV dampers are deliberately not supported (single-blade
  moment scales with r³ — size those from the damper maker's data).
- **Valve sizing**: standard liquid equation `Q = Kv·√(Δp/SG)` with
  `Kv = 0.865·Cv` (i.e. `Cv = 1.156·Kv`).
- **Hydronic flow**: `P[kW] = Q[m³/h]·SG·cp·ΔT / 3.6`, which reduces to
  `Q[m³/h] = P[kW] / (1.163·ΔT)` for water.

All units are handled internally in SI and converted at the edges (mm/in,
Nm/in-lb, m³/h/GPM, bar/psi/kPa, kW/RT/BTU/h/kcal/h).

## Repository layout

```
├── damper-actuator-torque-calculator/index.html
├── fcu-flow-calculator/index.html
├── valve-cv-calculator/index.html
└── assets/
    ├── tools.css      # calculator styles (self-contained, CSS variables at top)
    └── tools.js       # sizing engine, wired to any <form data-tool="…">
```

Each `index.html` is a plain static page: the form is standard HTML, the
results render into `data-out` attributes, and `tools.js` recalculates on
every `input`/`change` event.

## Why open source?

Sizing tools are how HVAC engineers actually work — we'd rather publish the
math than lock it behind a contact form. If you spot a bug or want a
calculation added (e.g. round-damper moment, butterfly-valve Kv), open an
issue or a PR.

## About DANRENS

DANRENS (Quanzhou) Intelligent Equipment Co., Ltd manufactures FCU
thermostats, room thermostats, electric valves, solenoid valves, damper
actuators, sensors and HVAC controls for OEM/ODM customers worldwide.

- Website: <https://www.danrens.com>
- Tools hub: <https://www.danrens.com/tools/>
- Contact: <https://www.danrens.com/contact/>

## License

[MIT](LICENSE) © 2026 DANRENS (Quanzhou) Intelligent Equipment Co., Ltd
