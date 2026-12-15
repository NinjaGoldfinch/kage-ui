import type { Component } from 'svelte';
import type { IconKey } from '../timeline/markers.js';
interface Props {
    name: IconKey;
    size?: number;
    class?: string;
}
declare const ReviewIcon: Component<Props, {}, "">;
type ReviewIcon = ReturnType<typeof ReviewIcon>;
export default ReviewIcon;
