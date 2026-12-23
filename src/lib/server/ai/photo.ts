import { PHOTO_MAX_BYTES, PHOTOS_TOTAL_MAX_BYTES, RECIPE_PHOTOS_MAX } from '$lib/domain/photo-size';

export type ImageMediaType = 'image/jpeg' | 'image/png' | 'image/webp';

export interface Photo {
	mediaType: ImageMediaType;
	/** Lives only in the request; never stored or logged. */
	data: Uint8Array;
}

export type PhotoProblem = 'photo-missing' | 'photo-type' | 'photo-too-large';
export type PhotosProblem = PhotoProblem | 'photos-too-many' | 'photos-too-large';

/** The media type a photo really is, judged by its first bytes rather than its name. */
export const sniffImage = (bytes: Uint8Array): ImageMediaType | null => {
	const starts = (...sig: number[]) => sig.every((b, i) => bytes[i] === b);
	if (starts(0xff, 0xd8, 0xff)) return 'image/jpeg';
	if (starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return 'image/png';
	const ascii = (from: number, to: number) => String.fromCharCode(...bytes.slice(from, to));
	if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'image/webp';
	return null;
};

/** Reads an uploaded photo, or says why it cannot be used. */
export const readPhoto = async (file: File | null): Promise<Photo | PhotoProblem> => {
	if (!file || file.size === 0) return 'photo-missing';
	if (file.size > PHOTO_MAX_BYTES) return 'photo-too-large';
	const data = new Uint8Array(await file.arrayBuffer());
	const mediaType = sniffImage(data);
	return mediaType ? { mediaType, data } : 'photo-type';
};

/** Reads the photos of one recipe, or says why they cannot be used. Empty file fields are ignored. */
export const readPhotos = async (files: File[]): Promise<Photo[] | PhotosProblem> => {
	const chosen = files.filter((f) => f.size > 0);
	if (chosen.length === 0) return 'photo-missing';
	if (chosen.length > RECIPE_PHOTOS_MAX) return 'photos-too-many';
	if (chosen.length > 1 && chosen.reduce((sum, f) => sum + f.size, 0) > PHOTOS_TOTAL_MAX_BYTES)
		return 'photos-too-large';
	const photos: Photo[] = [];
	for (const file of chosen) {
		const photo = await readPhoto(file);
		if (typeof photo === 'string') return photo;
		photos.push(photo);
	}
	return photos;
};
