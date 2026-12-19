package dev.osrsapi.iconrenderer;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.nio.ByteBuffer;
import java.util.Arrays;
import net.runelite.cache.definitions.ModelDefinition;
import org.junit.jupiter.api.Test;

class SkeletalPoseTest
{
	/** One bone, 100 along x from the origin, turned a quarter about z so missing curves must keep that. */
	private static byte[] skeleton()
	{
		ByteBuffer out = ByteBuffer.allocate(1 + 2 + 1 + 2 + 64 + 12);
		out.put((byte) 0).putShort((short) 1).put((byte) 1).putShort((short) -1);
		for (float value : new float[]{0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1, 0, 100, 0, 0, 1})
		{
			out.putFloat(value);
		}
		return out.array();
	}

	/** Moves the bone to x = 200 at tick 0 and 300 at tick 10, leaving everything else at rest. */
	private static byte[] animation()
	{
		ByteBuffer out = ByteBuffer.allocate(10 + 9 + 2 * 22);
		out.put((byte) 1).putShort((short) 7).putInt(0).put((byte) 0).putShort((short) 1);
		out.put((byte) 1).put((byte) 64).put((byte) 4).putShort((short) 2).putInt(0);
		out.putShort((short) 0).putFloat(200).put(new byte[16]);
		out.putShort((short) 10).putFloat(300).put(new byte[16]);
		return out.array();
	}

	private static ModelDefinition model()
	{
		ModelDefinition model = new ModelDefinition();
		model.vertexCount = 2;
		model.vertexX = new int[]{100, 100};
		model.vertexY = new int[]{-10, -10};
		model.vertexZ = new int[]{5, 5};
		model.animayaGroups = new int[][]{{0}, {}};
		model.animayaScales = new int[][]{{255}, {}};
		return model;
	}

	@Test
	void movesWeightedVerticesWithTheirBone()
	{
		assertEquals(7, SkeletalPose.skeletonId(animation()));
		for (int[] tickAndX : new int[][]{{0, 200}, {5, 250}, {99, 300}})
		{
			ModelDefinition model = model();
			SkeletalPose.apply(model, skeleton(), animation(), tickAndX[0]);
			assertArrayEquals(new int[]{tickAndX[1], 100}, model.vertexX);
			assertArrayEquals(new int[]{-10, -10}, model.vertexY);
			assertArrayEquals(new int[]{5, 5}, model.vertexZ);
		}
	}

	@Test
	void leavesTheModelAloneWhenTheDataIsNotAsExpected()
	{
		ModelDefinition model = model();
		byte[] longer = Arrays.copyOf(animation(), animation().length + 1);
		assertThrows(IllegalStateException.class, () -> SkeletalPose.apply(model, skeleton(), longer, 0));
		assertArrayEquals(new int[]{100, 100}, model.vertexX);
	}
}
