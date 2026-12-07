# DESIGN.md

## 1. Purpose

This document defines the visual identity, design principles, and interface standards of this project.

All AI agents and developers MUST follow these guidelines when creating, modifying, or reviewing user interfaces.

**Primary objective:** Ensure visual consistency, usability, accessibility, and a distinctive visual identity while preventing generic AI-generated interfaces (AI Slop).

These guidelines are mandatory unless a specific requirement justifies an exception.

---

## 2. Design Philosophy

The interface must follow these principles:

- **Minimalism:** Prefer clean and intentional layouts.
- **Consistency:** Reuse established visual patterns.
- **Clarity:** Prioritize information hierarchy and readability.
- **Functionality:** Every visual element must have a purpose.
- **Restraint:** Avoid unnecessary decoration and visual effects.
- **Identity:** Maintain the project's established visual language.

Never introduce visual complexity without a functional or aesthetic justification.

---

## 3. Color System

### 3.1. Official Color Palette

The project MUST use the following primary palette:

| Token | Hex | Distribution | Purpose |
|---|---|---|---|
| Primary | #1C1C1C | 60% | Main backgrounds and dominant surfaces |
| Secondary | #EDE6D8 | 30% | Content surfaces and supporting areas |
| Accent | #E8B64C | 10% | CTAs, highlights, and interactive elements |

### 3.2. Color Usage

**Primary — #1C1C1C**
- Main application backgrounds.
- Navigation and sidebars.
- Dark surfaces.
- Primary visual foundation.

**Secondary — #EDE6D8**
- Light content surfaces.
- Cards and panels.
- Text on dark backgrounds.
- Supporting visual elements.

**Accent — #E8B64C**
- Primary action buttons.
- Important highlights.
- Active indicators.
- Interactive emphasis.

### 3.3. Color Rules

- Follow the 60/30/10 visual distribution principle.
- Do not introduce additional brand colors.
- Accent color must be used selectively.
- Avoid competing accent colors.
- Maintain sufficient text contrast.
- Semantic colors (success, error, warning, information) are allowed when functionally necessary.
- Never use color as the only way to communicate information.

---

## 4. Spacing System

Use a spacing scale based on multiples of 4px.

| Token | Value |
|---|---|
| space-1 | 4px |
| space-2 | 8px |
| space-3 | 12px |
| space-4 | 16px |
| space-6 | 24px |
| space-8 | 32px |
| space-12 | 48px |
| space-16 | 64px |
| space-20 | 80px |

### Spacing Rules

- Always prefer predefined spacing tokens.
- Avoid arbitrary spacing values.
- Maintain consistent internal component spacing.
- Use larger spacing to separate distinct sections.
- Keep related elements visually grouped.
- Avoid unnecessarily crowded layouts.

Exceptions are permitted when required by precise alignment or component-specific constraints.

---

## 5. Typography

Use a consistent typographic hierarchy.

| Token | Size |
|---|---|
| Display | 48px |
| H1 | 36px |
| H2 | 28px |
| H3 | 24px |
| H4 | 20px |
| Body Large | 18px |
| Body | 16px |
| Body Small | 14px |
| Caption | 12px |

### Typography Rules

- Use a maximum of two font families.
- Maintain consistent font weights.
- Avoid arbitrary font sizes.
- Prioritize readability over decoration.
- Maintain a clear heading hierarchy.
- Avoid oversized typography without a clear purpose.

---

## 6. Layout and Grid

- Maintain consistent alignment.
- Use a predictable layout grid.
- Establish clear visual hierarchy.
- Avoid unnecessary empty space.
- Avoid excessive information density.
- Use consistent content widths.
- Group related information logically.

### Responsive Design

All interfaces MUST support:

- Mobile.
- Tablet.
- Desktop.

Rules:

- Do not simply shrink desktop layouts.
- Adapt navigation and content hierarchy.
- Prevent horizontal overflow.
- Preserve readability and usability.
- Use consistent responsive breakpoints throughout the project.

---

## 7. Components

All components must follow established visual patterns.

### Buttons

- Consistent height, padding, radius, and typography.
- Clearly distinguish primary, secondary, and destructive actions.
- Include hover, focus, active, and disabled states.
- Use the Accent color selectively for primary actions.

### Cards

- Consistent internal spacing.
- Consistent border radius.
- Avoid unnecessary nesting.
- Do not turn every content section into a card.

### Inputs

- Consistent height and padding.
- Clearly defined focus, error, disabled, and filled states.
- Labels and validation messages must remain readable.

### Modals

- Consistent structure and spacing.
- Clear visual hierarchy.
- Obvious dismissal behavior.
- Avoid unnecessary information.

### Icons

- Use a consistent icon library.
- Never mix different icon families.
- Avoid emojis as substitutes for interface icons.
- Icons must communicate meaning or functionality.

---

## 8. Borders, Radius and Shadows

### Border Radius

| Token | Value |
|---|---|
| radius-sm | 4px |
| radius-md | 8px |
| radius-lg | 12px |
| radius-xl | 16px |
| radius-full | 9999px |

### Shadows

- Prefer subtle elevation.
- Use shadows only when they improve visual hierarchy.
- Avoid excessive shadows and glowing effects.
- Do not apply shadows indiscriminately.

---

## 9. Motion and Animation

- Animations must have a functional purpose.
- Prefer subtle transitions.
- Maintain consistent timing and easing.
- Avoid unnecessary decorative animations.
- Respect reduced-motion preferences.

---

## 10. Anti-AI-Slop Rules

The following patterns MUST be avoided unless explicitly justified:

- Excessive gradients.
- Unnecessary glassmorphism.
- Excessive rounded containers.
- Cards used for every piece of content.
- Random decorative elements.
- Unnecessary glowing effects.
- Excessive shadows.
- Arbitrary spacing and typography.
- Generic layouts without product identity.
- Excessive animations.
- Decorative icons without functional meaning.
- Repeated visual patterns without considering content hierarchy.

**Important:** These rules do not prohibit creative design. They prevent arbitrary design decisions.

---

## 11. Accessibility

- Maintain sufficient color contrast.
- Provide visible keyboard focus states.
- Use semantic HTML.
- Ensure interactive elements have accessible labels.
- Never communicate status through color alone.
- Support keyboard navigation.
- Respect reduced-motion preferences.

---

## 12. AI Agent Instructions

Before implementing any interface, agents MUST:

1. Read this document.
2. Inspect existing components and design tokens.
3. Identify reusable patterns.
4. Follow the established visual language.
5. Avoid introducing arbitrary styles.
6. Verify responsive behavior.
7. Validate accessibility.

Before introducing a new design token or component:

1. Check whether an equivalent already exists.
2. Evaluate whether existing patterns can be reused.
3. Introduce new patterns only when justified.

After implementation:

1. Review visual consistency.
2. Check spacing and alignment.
3. Verify responsive behavior.
4. Check interaction states.
5. Validate accessibility.
6. Ensure no unnecessary decorative elements were introduced.

### Final Principle

**Consistency over improvisation. Function over decoration. Identity over generic aesthetics.**

Every design decision must have a clear purpose.