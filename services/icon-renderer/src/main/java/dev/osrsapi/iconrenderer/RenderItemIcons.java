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
import net.runelite.cache.SpriteManager;
import net.runelite.cache.TextureManager;
import net.runelite.cache.definitions.ItemDefinition;
import net.runelite.cache.definitions.loaders.ModelLoader;
import net.runelite.cache.definitions.providers.ModelProvider;
import net.runelite.cache.fs.Archive;
import net.runelite.cache.fs.Store;
import net.runelite.cache.item.ItemSpriteFactory;

/** Renders a 36x32 inventory icon PNG per named item of an OSRS disk-store cache, using RuneLite's rasterizer. */
public final class RenderItemIcons
{
	/** Large enough that stackable items show their full-stack sprite rather than a single unit. */
	private static final int STACK_QUANTITY = 10_000;
	private static final int BORDER = 1;
	private static final int SHADOW_COLOR = 0x302020;

	public static void main(String[] args) throws Exception
	{
		if (args.length < 2)
		{
			System.err.println("Usage: RenderItemIcons <cacheDir> <outDir> [commaSeparatedItemIds]");
			System.exit(2);
		}

		File outDir = new File(args[1]);
		if (!outDir.isDirectory() && !outDir.mkdirs())
		{
			throw new IOException("Cannot create output directory " + outDir);
		}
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

			// ImageIO's plugin registry is not safe to initialise from several threads at once.
			ImageIO.write(new BufferedImage(1, 1, BufferedImage.TYPE_INT_ARGB), "png", new ByteArrayOutputStream());

			List<Integer> itemIds = itemManager.getItems().stream()
				.filter(RenderItemIcons::hasName)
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
					ImageIO.write(icon, "png", new File(outDir, id + ".png"));
					rendered.incrementAndGet();
				}
				catch (Exception e)
				{
					failed.add(id);
				}
			});

			System.out.printf("Rendered %d icons to %s in %ds%n", rendered.get(), outDir,
				(System.currentTimeMillis() - start) / 1000);
			if (!failed.isEmpty())
			{
				System.out.println("Failed: " + failed);
			}
			if (rendered.get() == 0)
			{
				System.exit(1);
			}
			if (onlyIds.isEmpty())
			{
				// The server compares this with its loaded cache to warn about outdated icons.
				Files.writeString(new File(outDir, ".cache-id").toPath(), cacheDir.getName());
			}
		}
	}

	private static boolean hasName(ItemDefinition item)
	{
		return item.name != null && !item.name.equalsIgnoreCase("null");
	}
}
