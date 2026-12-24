"use client";

import { XIcon } from "lucide-react";
import { Dialog as SheetPrimitive } from "radix-ui";
import * as React from "react";

import { juntarClasses } from "@/lib/utils";

/**
 * Drawer root (Radix Dialog): open state and focus handling.
 *
 * @param props - Props of the underlying element.
 *
 * @returns The rendered element.
 */
function Sheet({ ...props }: React.ComponentProps<typeof SheetPrimitive.Root>) {
	return <SheetPrimitive.Root data-slot="sheet" {...props} />;
}

/**
 * Button that opens the drawer and gets the focus back when it closes.
 *
 * @param props - Props of the underlying element.
 *
 * @returns The rendered element.
 */
function SheetTrigger({ ...props }: React.ComponentProps<typeof SheetPrimitive.Trigger>) {
	return <SheetPrimitive.Trigger data-slot="sheet-trigger" {...props} />;
}

/**
 * Button that closes the drawer.
 *
 * @param props - Props of the underlying element.
 *
 * @returns The rendered element.
 */
function SheetClose({ ...props }: React.ComponentProps<typeof SheetPrimitive.Close>) {
	return <SheetPrimitive.Close data-slot="sheet-close" {...props} />;
}

/**
 * Renders the drawer outside the page flow.
 *
 * @param props - Props of the underlying element.
 *
 * @returns The rendered element.
 */
function SheetPortal({ ...props }: React.ComponentProps<typeof SheetPrimitive.Portal>) {
	return <SheetPrimitive.Portal data-slot="sheet-portal" {...props} />;
}

/**
 * Dimmed backdrop behind the open drawer; a click closes it.
 *
 * @param props - Props of the underlying element.
 * @param props.className - Extra classes.
 *
 * @returns The rendered element.
 */
function SheetOverlay({
	className,
	...props
}: React.ComponentProps<typeof SheetPrimitive.Overlay>) {
	return (
		<SheetPrimitive.Overlay
			data-slot="sheet-overlay"
			className={juntarClasses(
				"fixed inset-0 z-50 bg-(--sombra-00000055) data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0",
				className,
			)}
			{...props}
		/>
	);
}

/**
 * Panel of the drawer, sliding in from one side.
 *
 * @param props - Props of the underlying element.
 * @param props.className - Extra classes.
 * @param props.children - Content.
 * @param props.side - Side it opens from.
 * @param props.showCloseButton - Whether to show the close button.
 * @param props.overlayClassName - Extra classes of the backdrop.
 *
 * @returns The rendered element.
 */
function SheetContent({
	className,
	children,
	side = "right",
	showCloseButton = true,
	overlayClassName,
	...props
}: React.ComponentProps<typeof SheetPrimitive.Content> & {
	side?: "top" | "right" | "bottom" | "left";
	showCloseButton?: boolean;
	overlayClassName?: string;
}) {
	return (
		<SheetPortal>
			<SheetOverlay className={overlayClassName} />
			<SheetPrimitive.Content
				data-slot="sheet-content"
				className={juntarClasses(
					"fixed z-50 flex flex-col gap-4 bg-background shadow-lg transition ease-in-out data-[state=closed]:animate-out data-[state=closed]:duration-300 data-[state=open]:animate-in data-[state=open]:duration-500",
					side === "right" &&
						"inset-y-0 right-0 h-full w-3/4 border-l data-[state=closed]:slide-out-to-right data-[state=open]:slide-in-from-right sm:max-w-sm",
					side === "left" &&
						"inset-y-0 left-0 h-full w-3/4 border-r data-[state=closed]:slide-out-to-left data-[state=open]:slide-in-from-left sm:max-w-sm",
					side === "top" &&
						"inset-x-0 top-0 h-auto border-b data-[state=closed]:slide-out-to-top data-[state=open]:slide-in-from-top",
					side === "bottom" &&
						"inset-x-0 bottom-0 h-auto border-t data-[state=closed]:slide-out-to-bottom data-[state=open]:slide-in-from-bottom",
					className,
				)}
				{...props}
			>
				{children}
				{showCloseButton && (
					<SheetPrimitive.Close className="absolute top-4 right-4 rounded-xs opacity-70 ring-offset-background transition-opacity hover:opacity-100 focus:ring-2 focus:ring-ring focus:ring-offset-2 focus:outline-hidden disabled:pointer-events-none data-[state=open]:bg-secondary">
						<XIcon className="size-4" />
						<span className="sr-only">Close</span>
					</SheetPrimitive.Close>
				)}
			</SheetPrimitive.Content>
		</SheetPortal>
	);
}

/**
 * Top area of the drawer, for its title and description.
 *
 * @param props - Props of the underlying element.
 * @param props.className - Extra classes.
 *
 * @returns The rendered element.
 */
function SheetHeader({ className, ...props }: React.ComponentProps<"div">) {
	return (
		<div
			data-slot="sheet-header"
			className={juntarClasses("flex flex-col gap-1.5 p-4", className)}
			{...props}
		/>
	);
}

/**
 * Accessible name of the drawer.
 *
 * @param props - Props of the underlying element.
 * @param props.className - Extra classes.
 *
 * @returns The rendered element.
 */
function SheetTitle({ className, ...props }: React.ComponentProps<typeof SheetPrimitive.Title>) {
	return (
		<SheetPrimitive.Title
			data-slot="sheet-title"
			className={juntarClasses("font-semibold text-foreground", className)}
			{...props}
		/>
	);
}

/**
 * Accessible description of the drawer.
 *
 * @param props - Props of the underlying element.
 * @param props.className - Extra classes.
 *
 * @returns The rendered element.
 */
function SheetDescription({
	className,
	...props
}: React.ComponentProps<typeof SheetPrimitive.Description>) {
	return (
		<SheetPrimitive.Description
			data-slot="sheet-description"
			className={juntarClasses("text-sm text-muted-foreground", className)}
			{...props}
		/>
	);
}

export { Sheet, SheetTrigger, SheetClose, SheetContent, SheetHeader, SheetTitle, SheetDescription };
