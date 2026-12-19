package net.runelite.cache.item;

import java.awt.image.BufferedImage;
import java.io.IOException;
import java.lang.reflect.Method;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import dev.osrsapi.iconrenderer.SkeletalPose;
import java.util.concurrent.atomic.AtomicInteger;
import net.runelite.cache.ConfigType;
import net.runelite.cache.IndexType;
import net.runelite.cache.definitions.FrameDefinition;
import net.runelite.cache.definitions.FramemapDefinition;
import net.runelite.cache.definitions.ModelDefinition;
import net.runelite.cache.definitions.NpcDefinition;
import net.runelite.cache.definitions.SequenceDefinition;
import net.runelite.cache.definitions.loaders.FrameLoader;
import net.runelite.cache.definitions.loaders.FramemapLoader;
import net.runelite.cache.definitions.loaders.SequenceLoader;
import net.runelite.cache.definitions.providers.ModelProvider;
import net.runelite.cache.definitions.providers.SpriteProvider;
import net.runelite.cache.definitions.providers.TextureProvider;
import net.runelite.cache.fs.Archive;
import net.runelite.cache.fs.ArchiveFiles;
import net.runelite.cache.fs.Store;

/**
 * Draws an NPC's body or chathead with RuneLite's rasterizer. RuneLite only exposes that rasterizer for item icons,
 * which is why this class lives in its package.
 */
public final class NpcImageRenderer
{
	private static final int CANVAS = 384;
	private static final int BODY_PITCH = 100;
	private static final int HEAD_PITCH = 40;
	/** The angle the game turns a chathead to in dialogue. */
	private static final int HEAD_YAW = 1882;
	private static final int PRIORITY_FACE_LIMIT = 2000;

	private final Store store;
	private final Object storeLock;
	private final ModelProvider models;
	private final SpriteProvider sprites;
	private final TextureProvider textures;
	private final Method light;
	/** Each of these archives holds thousands of files and takes long to unpack, so each is unpacked only once. */
	private final Map<Integer, ArchiveFiles> frameArchives = new HashMap<>();
	private final Map<Integer, ArchiveFiles> skeletalArchives = new HashMap<>();
	private final AtomicInteger unreadableAnimations = new AtomicInteger();
	private ArchiveFiles sequences;
	private int sequencesRevision;

	public NpcImageRenderer(Store store, Object storeLock, ModelProvider models, SpriteProvider sprites,
		TextureProvider textures) throws NoSuchMethodException
	{
		this.store = store;
		this.storeLock = storeLock;
		this.models = models;
		this.sprites = sprites;
		this.textures = textures;
		light = ItemSpriteFactory.class.getDeclaredMethod("light", ModelDefinition.class,
			int.class, int.class, int.class, int.class, int.class);
		light.setAccessible(true);
	}

	/** How many NPCs kept the model's rest pose because their skeletal animation could not be read. */
	public int unreadableAnimations()
	{
		return unreadableAnimations.get();
	}

	/** The NPC in the first frame of its standing animation, or null when it has nothing to draw. */
	public BufferedImage body(NpcDefinition npc) throws Exception
	{
		if (npc.models == null)
		{
			return null;
		}
		ModelDefinition model = recolored(npc, npc.models);
		pose(model, npc.standingAnimation);
		model.resize(npc.widthScale, npc.heightScale, npc.widthScale);
		return draw(model, npc.ambient + 64, npc.contrast + 850, BODY_PITCH, 0);
	}

	public BufferedImage chathead(NpcDefinition npc) throws Exception
	{
		return npc.chatheadModels == null ? null
			: draw(recolored(npc, npc.chatheadModels), 64, 850, HEAD_PITCH, HEAD_YAW);
	}

	private ModelDefinition recolored(NpcDefinition npc, int[] modelIds) throws IOException
	{
		ModelDefinition model = merge(modelIds);
		if (npc.recolorToFind != null)
		{
			for (int i = 0; i < npc.recolorToFind.length; i++)
			{
				model.recolor(npc.recolorToFind[i], npc.recolorToReplace[i]);
			}
		}
		if (npc.retextureToFind != null && model.faceTextures != null)
		{
			for (int i = 0; i < npc.retextureToFind.length; i++)
			{
				model.retexture(npc.retextureToFind[i], npc.retextureToReplace[i]);
			}
		}
		return model;
	}

	private void pose(ModelDefinition model, int sequenceId) throws IOException
	{
		if (sequenceId < 0)
		{
			return;
		}
		SequenceDefinition sequence;
		synchronized (storeLock)
		{
			if (sequences == null)
			{
				Archive archive = store.getIndex(IndexType.CONFIGS).getArchive(ConfigType.SEQUENCE.getId());
				sequencesRevision = archive.getRevision();
				sequences = files(archive);
			}
			sequence = new SequenceLoader().configureForRevision(sequencesRevision)
				.load(sequenceId, sequences.findFile(sequenceId).getContents());
		}
		if (sequence.frameIDs != null && sequence.frameIDs.length > 0)
		{
			if (model.getVertexGroups() != null)
			{
				poseWithFrame(model, sequence.frameIDs[0]);
			}
		}
		else if (sequence.animMayaID >= 0)
		{
			poseWithSkeleton(model, sequence);
		}
	}

	private void poseWithSkeleton(ModelDefinition model, SequenceDefinition sequence)
	{
		try
		{
			byte[] animation = animationFile(skeletalArchives, SkeletalPose.ANIMATION_INDEX, sequence.animMayaID);
			byte[] skeleton;
			synchronized (storeLock)
			{
				Archive archive = store.getIndex(IndexType.SKELETONS).getArchive(SkeletalPose.skeletonId(animation));
				skeleton = archive.decompress(store.getStorage().loadArchive(archive));
			}
			SkeletalPose.apply(model, skeleton, animation, sequence.animMayaStart);
		}
		// A game update can change these undocumented files; a rest pose is better than no picture.
		catch (IOException | RuntimeException e)
		{
			unreadableAnimations.incrementAndGet();
		}
	}

	/** {@code id} holds the archive in its upper half and the file in its lower one. */
	private byte[] animationFile(Map<Integer, ArchiveFiles> unpacked, int index, int id) throws IOException
	{
		synchronized (storeLock)
		{
			ArchiveFiles files = unpacked.get(id >> 16);
			if (files == null)
			{
				files = files(store.findIndex(index).getArchive(id >> 16));
				unpacked.put(id >> 16, files);
			}
			return files.findFile(id & 0xffff).getContents();
		}
	}

	private void poseWithFrame(ModelDefinition model, int frameId) throws IOException
	{
		byte[] data = animationFile(frameArchives, IndexType.ANIMATIONS.getNumber(), frameId);
		int framemapId = (data[0] & 0xff) << 8 | data[1] & 0xff;
		FramemapDefinition framemap;
		synchronized (storeLock)
		{
			Archive archive = store.getIndex(IndexType.SKELETONS).getArchive(framemapId);
			framemap = new FramemapLoader().load(framemapId, archive.decompress(store.getStorage().loadArchive(archive)));
		}
		FrameDefinition frame = new FrameLoader().load(framemap, frameId, data);

		// ModelDefinition keeps the animation origin in static fields, so only one model can be posed at a time.
		synchronized (ModelDefinition.class)
		{
			for (int i = 0; i < frame.getTranslatorCount(); i++)
			{
				int group = frame.getIndexFrameIds()[i];
				model.animate(framemap.types[group], framemap.frameMaps[group], frame.getTranslator_x()[i],
					frame.getTranslator_y()[i], frame.getTranslator_z()[i]);
			}
		}
	}

	private ArchiveFiles files(Archive archive) throws IOException
	{
		return archive.getFiles(store.getStorage().loadArchive(archive));
	}

	private ModelDefinition merge(int[] ids) throws IOException {
		List<ModelDefinition> parts = new ArrayList<>();
		for (int id : ids) parts.add(models.provide(id));
		if (parts.size() == 1) return parts.get(0);
		int v = 0, f = 0, t = 0;
		for (ModelDefinition p : parts) { v += p.vertexCount; f += p.faceCount; t += p.numTextureFaces; }
		ModelDefinition m = new ModelDefinition();
		m.id = ids[0]; m.vertexCount = v; m.faceCount = f; m.numTextureFaces = t;
		m.vertexX = new int[v]; m.vertexY = new int[v]; m.vertexZ = new int[v];
		m.animayaGroups = new int[v][];
		m.animayaScales = new int[v][];
		m.faceIndices1 = new int[f]; m.faceIndices2 = new int[f]; m.faceIndices3 = new int[f];
		m.faceColors = new short[f]; m.faceRenderTypes = new byte[f]; m.faceRenderPriorities = new byte[f];
		m.faceTransparencies = new byte[f]; m.faceTextures = new short[f]; m.textureCoords = new byte[f];
		m.textureRenderTypes = new byte[t]; m.texIndices1 = new short[t]; m.texIndices2 = new short[t]; m.texIndices3 = new short[t];
		Arrays.fill(m.faceTextures, (short) -1); Arrays.fill(m.textureCoords, (byte) -1);
		v = f = t = 0;
		for (ModelDefinition p : parts) {
			System.arraycopy(p.vertexX, 0, m.vertexX, v, p.vertexCount);
			System.arraycopy(p.vertexY, 0, m.vertexY, v, p.vertexCount);
			System.arraycopy(p.vertexZ, 0, m.vertexZ, v, p.vertexCount);
			if (p.animayaGroups != null)
			{
				System.arraycopy(p.animayaGroups, 0, m.animayaGroups, v, p.vertexCount);
				System.arraycopy(p.animayaScales, 0, m.animayaScales, v, p.vertexCount);
			}
			for (int i = 0; i < p.faceCount; i++) {
				m.faceIndices1[f + i] = p.faceIndices1[i] + v;
				m.faceIndices2[f + i] = p.faceIndices2[i] + v;
				m.faceIndices3[f + i] = p.faceIndices3[i] + v;
				m.faceColors[f + i] = p.faceColors[i];
				if (p.faceRenderTypes != null) m.faceRenderTypes[f + i] = p.faceRenderTypes[i];
				m.faceRenderPriorities[f + i] = p.faceRenderPriorities != null ? p.faceRenderPriorities[i] : p.priority;
				if (p.faceTransparencies != null) m.faceTransparencies[f + i] = p.faceTransparencies[i];
				if (p.faceTextures != null) m.faceTextures[f + i] = p.faceTextures[i];
				if (p.textureCoords != null && p.textureCoords[i] != -1) m.textureCoords[f + i] = (byte) ((p.textureCoords[i] & 255) + t);
			}
			for (int i = 0; i < p.numTextureFaces; i++) {
				m.textureRenderTypes[t + i] = p.textureRenderTypes[i];
				m.texIndices1[t + i] = (short) (p.texIndices1[i] + v);
				m.texIndices2[t + i] = (short) (p.texIndices2[i] + v);
				m.texIndices3[t + i] = (short) (p.texIndices3[i] + v);
			}
			v += p.vertexCount; f += p.faceCount; t += p.numTextureFaces;
		}
		m.setVertexGroups(mergedVertexGroups(parts));
		return m;
	}
	/** ModelLoader has already sorted each part's vertices into the groups that animations move. */
	private static int[][] mergedVertexGroups(List<ModelDefinition> parts)
	{
		List<List<Integer>> groups = new ArrayList<>();
		int offset = 0;
		for (ModelDefinition part : parts)
		{
			int[][] partGroups = part.getVertexGroups();
			for (int group = 0; partGroups != null && group < partGroups.length; group++)
			{
				if (group == groups.size())
				{
					groups.add(new ArrayList<>());
				}
				for (int vertex : partGroups[group])
				{
					groups.get(group).add(vertex + offset);
				}
			}
			offset += part.vertexCount;
		}
		return groups.isEmpty() ? null
			: groups.stream().map(group -> group.stream().mapToInt(Integer::intValue).toArray()).toArray(int[][]::new);
	}

	/** The rasterizer's buffers are sized for player-like models; the largest bosses have more faces than that. */
	private static void widen(Model model)
	{
		if (model.indicesCount > PRIORITY_FACE_LIMIT)
		{
			model.orderedFaces = new int[model.orderedFaces.length][model.indicesCount];
			model.eq10 = new int[model.indicesCount];
			model.eq11 = new int[model.indicesCount];
		}
	}

	/** Cropped to the drawn pixels; null when nothing was drawn. */
	private BufferedImage draw(ModelDefinition definition, int ambient, int contrast, int pitch, int yaw) throws Exception
	{
		Model model = (Model) light.invoke(null, definition, ambient, contrast, -30, -50, -30);
		widen(model);
		SpritePixels canvas = new SpritePixels(CANVAS, CANVAS);
		Graphics3D graphics = new Graphics3D(new RSTextureProvider(textures, sprites));
		graphics.setBrightness(0.6);
		graphics.setRasterBuffer(canvas.pixels, CANVAS, CANVAS);
		graphics.reset();
		graphics.setRasterClipping();
		graphics.setOffset(CANVAS / 2, CANVAS / 2);
		graphics.rasterGouraudLowRes = false;
		model.calculateBoundsCylinder();

		int minY = Integer.MAX_VALUE;
		int maxY = Integer.MIN_VALUE;
		long radiusSquared = 0;
		for (int i = 0; i < model.verticesCount; i++)
		{
			minY = Math.min(minY, model.verticesY[i]);
			maxY = Math.max(maxY, model.verticesY[i]);
			radiusSquared = Math.max(radiusSquared, (long) model.verticesX[i] * model.verticesX[i]
				+ (long) model.verticesZ[i] * model.verticesZ[i]);
		}
		// Far enough back that the model spans about three quarters of the canvas, whatever its size.
		int extent = (int) Math.max(maxY - minY, 2 * Math.sqrt(radiusSquared));
		int depth = Math.max(100, extent * 512 / (CANVAS * 3 / 4));
		int height = depth * Graphics3D.SINE[pitch] >> 16;
		model.projectAndDraw(graphics, 0, yaw, 0, pitch, 0, height - (minY + maxY) / 2,
			depth * Graphics3D.COSINE[pitch] >> 16);

		int left = CANVAS;
		int top = CANVAS;
		int right = -1;
		int bottom = -1;
		for (int y = 0; y < CANVAS; y++)
		{
			for (int x = 0; x < CANVAS; x++)
			{
				if (canvas.pixels[y * CANVAS + x] != 0)
				{
					left = Math.min(left, x);
					top = Math.min(top, y);
					right = Math.max(right, x);
					bottom = Math.max(bottom, y);
				}
			}
		}
		return right < 0 ? null
			: canvas.toBufferedImage().getSubimage(left, top, right - left + 1, bottom - top + 1);
	}
}
