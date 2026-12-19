package dev.osrsapi.iconrenderer;

import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.IOException;
import java.nio.file.Files;
import java.util.Arrays;
import java.util.List;
import java.util.Queue;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentLinkedQueue;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.stream.Collectors;
import javax.imageio.ImageIO;
import net.runelite.cache.IndexType;
import net.runelite.cache.ItemManager;
import net.runelite.cache.NpcManager;
import net.runelite.cache.SpriteManager;
import net.runelite.cache.TextureManager;
import net.runelite.cache.definitions.NpcDefinition;
import net.runelite.cache.definitions.loaders.ModelLoader;
import net.runelite.cache.definitions.providers.ModelProvider;
import net.runelite.cache.fs.Archive;
import net.runelite.cache.fs.Store;
import net.runelite.cache.item.ItemSpriteFactory;
import net.runelite.cache.item.NpcImageRenderer;

/**
 * Renders PNGs from an OSRS disk-store cache using RuneLite's rasterizer: an inventory icon per named item, and a body
 * and chathead per named NPC.
 */
public final class RenderImages
{
	/** Large enough that stackable items show their full-stack sprite rather than a single unit. */
	private static final int STACK_QUANTITY = 10_000;
	private static final int BORDER = 1;
	private static final int SHADOW_COLOR = 0x302020;

	public static void main(String[] args) throws Exception
	{
		if (args.length < 2)
		{
			System.err.println("Usage: RenderImages <cacheDir> <imagesDir> [commaSeparatedItemAndNpcIds]");
			System.exit(2);
		}

		File imagesDir = new File(args[1]);
		File itemDir = directory(imagesDir, "items");
		File npcDir = directory(imagesDir, "npcs");
		File chatheadDir = directory(imagesDir, "chatheads");
		Set<Integer> onlyIds = args.length > 2 && !args[2].isEmpty()
			? Arrays.stream(args[2].split(",")).map(String::trim).map(Integer::valueOf).collect(Collectors.toSet())
			: Set.of();

		// Resolved once: the "current" link can move to a newer cache while we render.
		File cacheDir = new File(args[0]).getCanonicalFile();
		long start = System.currentTimeMillis();
		try (Store store = new Store(cacheDir))
		{
			store.load();

			ItemManager itemManager = new ItemManager(store);
			itemManager.load();
			itemManager.link();

			SpriteManager spriteManager = new SpriteManager(store);
			spriteManager.load();

			TextureManager textureManager = new TextureManager(store);
			textureManager.load();

			// The disk store is not thread safe, and items share models heavily: read each model
			// archive once, under a lock, then let every task parse its own mutable copy.
			Object storeLock = new Object();
			ConcurrentHashMap<Integer, byte[]> modelBytes = new ConcurrentHashMap<>();
			ModelProvider modelProvider = modelId -> new ModelLoader().load(modelId,
				modelBytes.computeIfAbsent(modelId, id ->
				{
					synchronized (storeLock)
					{
						try
						{
							Archive archive = store.getIndex(IndexType.MODELS).getArchive(id);
							return archive.decompress(store.getStorage().loadArchive(archive));
						}
						catch (IOException e)
						{
							throw new RuntimeException(e);
						}
					}
				}));

			NpcManager npcManager = new NpcManager(store);
			npcManager.load();
			NpcImageRenderer npcRenderer =
				new NpcImageRenderer(store, storeLock, modelProvider, spriteManager, textureManager);

			// ImageIO's plugin registry is not safe to initialise from several threads at once.
			ImageIO.write(new BufferedImage(1, 1, BufferedImage.TYPE_INT_ARGB), "png", new ByteArrayOutputStream());

			List<Integer> itemIds = itemManager.getItems().stream()
				.filter(item -> hasName(item.name))
				.map(item -> item.id)
				.filter(id -> onlyIds.isEmpty() || onlyIds.contains(id))
				.collect(Collectors.toList());
			System.out.println("Rendering " + itemIds.size() + " items");

			AtomicInteger rendered = new AtomicInteger();
			Queue<Integer> failed = new ConcurrentLinkedQueue<>();
			itemIds.parallelStream().forEach(id ->
			{
				try
				{
					BufferedImage icon = ItemSpriteFactory.createSprite(itemManager, modelProvider, spriteManager,
						textureManager, id, STACK_QUANTITY, BORDER, SHADOW_COLOR, false);
					if (icon == null)
					{
						failed.add(id);
						return;
					}
					ImageIO.write(icon, "png", new File(itemDir, id + ".png"));
					rendered.incrementAndGet();
				}
				catch (Exception e)
				{
					failed.add(id);
				}
			});

			System.out.printf("Rendered %d icons to %s in %ds%n", rendered.get(), itemDir,
				(System.currentTimeMillis() - start) / 1000);
			if (!failed.isEmpty())
			{
				System.out.println("Failed items: " + failed);
			}

			List<NpcDefinition> npcs = npcManager.getNpcs().stream()
				.filter(npc -> hasName(npc.name))
				.filter(npc -> onlyIds.isEmpty() || onlyIds.contains(npc.id))
				.collect(Collectors.toList());
			System.out.println("Rendering " + npcs.size() + " NPCs");
			long npcStart = System.currentTimeMillis();
			AtomicInteger bodies = new AtomicInteger();
			AtomicInteger chatheads = new AtomicInteger();
			Queue<Integer> failedNpcs = new ConcurrentLinkedQueue<>();
			npcs.parallelStream().forEach(npc ->
			{
				try
				{
					write(npcRenderer.body(npc), new File(npcDir, npc.id + ".png"), bodies);
					write(npcRenderer.chathead(npc), new File(chatheadDir, npc.id + ".png"), chatheads);
				}
				catch (Exception e)
				{
					failedNpcs.add(npc.id);
				}
			});
			System.out.printf("Rendered %d NPC images and %d chatheads in %ds%n", bodies.get(), chatheads.get(),
				(System.currentTimeMillis() - npcStart) / 1000);
			if (npcRenderer.unreadableAnimations() > 0)
			{
				System.out.println(npcRenderer.unreadableAnimations()
					+ " NPCs kept their default pose: their skeletal animation could not be read");
			}
			if (!failedNpcs.isEmpty())
			{
				System.out.println("Failed NPCs: " + failedNpcs);
			}

			if (rendered.get() == 0 && bodies.get() == 0)
			{
				System.exit(1);
			}
			if (onlyIds.isEmpty())
			{
				// The server compares this with its loaded cache to warn about outdated images.
				Files.writeString(new File(imagesDir, ".cache-id").toPath(), cacheDir.getName());
			}
		}
	}

	private static File directory(File parent, String name) throws IOException
	{
		File directory = new File(parent, name);
		if (!directory.isDirectory() && !directory.mkdirs())
		{
			throw new IOException("Cannot create output directory " + directory);
		}
		return directory;
	}

	private static void write(BufferedImage image, File file, AtomicInteger count) throws IOException
	{
		if (image != null)
		{
			ImageIO.write(image, "png", file);
			count.incrementAndGet();
		}
	}

	private static boolean hasName(String name)
	{
		return name != null && !name.equalsIgnoreCase("null");
	}
}
