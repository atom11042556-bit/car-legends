import { Machine } from "@typeonce/effect-machine"
import { Schema } from "effect"

const Back = Schema.Literals(["home", "menu"])
const Origin = Schema.Literals(["Race", "Countdown"])

export const ScreenStates = Machine.state({
  states: {
    Home: {},
    Menu: {},
    Garage: { fields: { back: Back } },
    Settings: {},
    Countdown: {},
    Race: {},
    Paused: { fields: { from: Origin } },
    PausedSettings: { fields: { from: Origin } },
    Finish: {}
  }
})

export const ScreenEvents = Machine.eventsFromSchemas(
  Schema.TaggedUnion({
    OpenMenu: {},
    OpenGarage: {},
    OpenSettings: {},
    Back: {},
    Start: {},
    Go: {},
    Finish: {},
    Pause: {},
    Resume: {},
    OpenPauseSettings: {},
    Quit: {},
    Again: {},
    Restart: {}
  })
)

export const ScreenMachine = Machine.make({
  id: "Screens",
  root: ScreenStates,
  events: ScreenEvents
}).handle({
  initial: { target: "Home" },
  states: {
    Home: {
      on: {
        OpenMenu: { target: "Menu" },
        OpenGarage: { target: "Garage", data: () => ({ back: "home" as const }) },
        OpenSettings: { target: "Settings" }
      }
    },
    Menu: {
      on: {
        OpenGarage: { target: "Garage", data: () => ({ back: "menu" as const }) },
        Start: { target: "Countdown" },
        Back: { target: "Home" }
      }
    },
    Garage: {
      on: {
        Back: {
          branches: [{ target: "Home" }, { target: "Menu" }],
          resolve: ({ state, select }) => (state.back === "menu" ? select.target("Menu") : select.target("Home"))
        }
      }
    },
    Settings: { on: { Back: { target: "Home" } } },
    Countdown: {
      on: {
        Go: { target: "Race" },
        Pause: { target: "Paused", data: () => ({ from: "Countdown" as const }) }
      }
    },
    Race: {
      on: {
        Finish: { target: "Finish" },
        Restart: { target: "Countdown" },
        Pause: { target: "Paused", data: () => ({ from: "Race" as const }) }
      }
    },
    Paused: {
      on: {
        Resume: {
          branches: [{ target: "Race" }, { target: "Countdown" }],
          resolve: ({ state, select }) => (state.from === "Race" ? select.target("Race") : select.target("Countdown"))
        },
        OpenPauseSettings: {
          target: "PausedSettings",
          data: ({ state }) => ({ from: state.from })
        },
        Quit: { target: "Menu" }
      }
    },
    PausedSettings: {
      on: {
        Back: { target: "Paused", data: ({ state }) => ({ from: state.from }) }
      }
    },
    Finish: {
      on: {
        Again: { target: "Countdown" },
        Restart: { target: "Countdown" },
        Quit: { target: "Menu" },
        Back: { target: "Home" }
      }
    }
  }
})
