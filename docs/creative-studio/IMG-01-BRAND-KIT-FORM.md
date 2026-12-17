# IMG-01 Brand Kit settings form

The owner approved the existing QueueOra dashboard styling for this form on 2026-12-16. Formal Figma pixel-perfect certification is deferred. See `IMG-01-DESIGN-WAIVER.md`. This screen is not a Figma-fidelity implementation.

## Placement

A section on the existing workspace settings page. It does not add a Creative Studio destination, navigation item, or new upload control. The logo is chosen from images already stored for the active workspace.

## Fields

| Field | Control | Rules |
| --- | --- | --- |
| Logo | Existing workspace gallery picker | Optional. Save sends `logoGalleryImageId`. Another workspace's image is not listed. |
| Primary, secondary, and accent color | Three color fields with a text fallback | Optional. Value is `#RRGGBB`. Empty clears the color. |
| Default CTA | Single-line text | Optional. English or Bangla, stored as entered, at most 280 characters. |
| Disclaimer | Multiline text | Optional. English or Bangla, stored as entered, at most 280 characters. |
| Prohibited phrases | A list of text rows | Optional. Each phrase is at most 80 characters. At most 50 phrases. Blank rows are dropped. Duplicates are stored once. |

## Actions and access

- Members of the workspace can read the saved kit.
- Owners and admins can save. A member sees the fields and cannot submit a change.
- Save is one request to `PUT /api/brand-kit`.
- Errors stay on the field that failed. A missing logo returns the not-found message on the logo field. A color, length, or file-type error returns on that field.
- Keyboard order is logo, three colors, CTA, disclaimer, phrase list, then save. Every control has a visible label.

## Empty state

A workspace with no saved kit shows empty fields. That is not an error and does not create a row until an owner or admin saves.
