import Image from "next/image";

/**
 * Small channel badge: the OLX logo for portal listings, the Garcia logo otherwise.
 *
 * @param props - Component props.
 * @param props.olx - Whether the item comes from the OLX channel.
 *
 * @returns The rendered element.
 */
export default function CanalIcone({ olx = false }) {
	return (
		<span className="crm-channel-icon" aria-hidden="true">
			<Image
				src={olx ? "/canal-olx.svg" : "/garcia-logo-simples.png"}
				width={30}
				height={22}
				alt=""
			/>
		</span>
	);
}
