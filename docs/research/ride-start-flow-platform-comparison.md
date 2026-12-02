# Indoor ride start flows

Reviewed 2026-12-02 for the Vride start-flow discussion. This note compares only behavior described in first-party product documentation; it does not claim that a platform never has additional behavior not covered by its help pages.

## Findings

| Platform | Documented start flow | Warm-up handling |
| --- | --- | --- |
| Zwift | After pairing devices, choose a ride type and follow the on-screen steps. For a route-based free ride, choose a world and route, then select **Start Ride**. Workouts have their own selection/start flow. The cited documentation does not say that pairing or pedaling alone launches the activity. | Workout mode is a separate activity type. The cited pages do not describe an optional pre-ride warm-up for free rides. |
| ROUVY | Choose a route, configure ride options, then click **Start Ride**. | Ride setup explicitly lets the rider add a warm-up or cool-down before starting. |
| MyWhoosh | Its getting-started page says to pair a smart trainer or bike and then start riding; it also describes Free Ride and workouts as distinct experiences. | Its workout guide describes custom workouts with ramp-ups and ramp-downs. The cited material does not specify whether a normal free ride starts on a click or on the first pedal stroke. |

## Product implication for Vride

The strongest documented pattern is an explicit **Start Ride** action after device and route setup. Warm-up is best treated as a separate optional session choice or workout segment, rather than silently starting an activity as soon as the trainer is connected. None of the cited official sources establishes pedal-to-start as the universal behavior, so Vride should not present that as the industry standard.

## First-party sources

- Zwift, [Riding in Zwift](https://support.zwift.com/en_us/riding-in-zwift-SJei0wo3K) and [Workout Mode for Cycling](https://support.zwift.com/it/workout-mode-for-cycling-HkhS0S0F).
- ROUVY, [Getting Started with the ROUVY App](https://support.rouvy.com/hc/en-us/articles/19606011647889-Getting-Started-with-the-ROUVY-App).
- MyWhoosh, [How It Works](https://mywhoosh.com/how-it-works/) and [A Comprehensive Guide to MyWhoosh Workouts](https://mywhoosh.com/a-comprehensive-guide-to-mywhoosh-workouts/).
