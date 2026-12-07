# Independent review

Roles for one bounded component. Parallel implementation is not required and is not allowed unless D11 records an exception.

| Role | Duty |
| --- | --- |
| Agent A | Implementation inside the approved package |
| Agent B | Independent verification in a fresh context |
| Agent C | Specialist verification when the package names one (security, accessibility, or provider contract) |
| Owner | Scope approval and final acceptance |

Sequence: A finishes and writes the acceptance report from command output. B, and C when required, review without relying on A's summary alone. They read the diff, the test assertions, the execution log, and the visual evidence files.

No reviewer sets owner acceptance to passed. The owner line stays pending until the owner fills it.

B does not start the next component.
