# M4 — Review and chat completion

Preserve the M1–M3 typography, colours, borders and mobile discussion surface.
Goal: let reviewers resume unread discussions and inspect reply files without leaving the proof.

```mermaid
flowchart LR
  Pin --> Thread --> ReadPosition
  Reply --> Thumbnail --> Lightbox
  Chat --> QuickReply --> Composer
```

Wireframe: [proof / pins] [threads / unread count / reply thumbnails / composer].
Image thumbnails are lazy and bounded; a native modal provides Close and Escape.
PDF rows show an icon, filename and stored byte size when available. Signed URL errors
retain the reply and offer retry. Empty chats invite the first message. Composer height
follows visualViewport on mobile with safe-area padding. Three preset chips fill the draft;
they never send automatically. Keep named controls and visible keyboard focus.
Guest read positions are shared by holders of the same link, keyed by its nonce, never token.
