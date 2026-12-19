package dev.osrsapi.iconrenderer;

import java.nio.ByteBuffer;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import net.runelite.cache.definitions.ModelDefinition;

/**
 * Poses a model with one of the game's skeletal ("animaya") animations, which RuneLite's cache library cannot read.
 * The file layouts were learned from dennisdev/rs-map-viewer (BSD-2-Clause); the rotation order was checked against
 * the rest poses of the skeletons in the cache.
 */
public final class SkeletalPose
{
	public static final int ANIMATION_INDEX = 22;

	private static final int BONE_TRANSFORM = 1;
	/** Rotation x, y, z, then translation x, y, z, then scale x, y, z. */
	private static final int CURVES_PER_BONE = 9;
	private static final int UNUSED_BYTES_PER_POSE = 12;

	private static final class Bone
	{
		private final int parent;
		private final double[][][] restByPose;

		private Bone(int parent, double[][][] restByPose)
		{
			this.parent = parent;
			this.restByPose = restByPose;
		}
	}

	private SkeletalPose()
	{
	}

	/** The id of the skeleton an animation moves, which is its archive in the skeletons index. */
	public static int skeletonId(byte[] animation)
	{
		return ByteBuffer.wrap(animation, 1, 2).getShort() & 0xffff;
	}

	/**
	 * Moves the model's vertices to where they are at {@code tick} of the animation. Throws, leaving the model
	 * untouched, when the data is not laid out as expected.
	 */
	public static void apply(ModelDefinition model, byte[] skeleton, byte[] animation, int tick)
	{
		if (model.animayaGroups == null)
		{
			return;
		}
		Bone[] bones = readBones(skeleton);
		ByteBuffer in = ByteBuffer.wrap(animation);
		in.position(7);
		int poseId = in.get() & 0xff;
		Map<Integer, double[]> curves = readBoneCurves(in, tick);
		requireEnd(in);

		double[][][] bind = new double[bones.length][][];
		double[][][] posed = new double[bones.length][][];
		for (int i = 0; i < bones.length; i++)
		{
			bind[i] = bones[i].restByPose[poseId];
			posed[i] = curves.containsKey(i) ? compose(withRestValues(curves.get(i), bind[i])) : bind[i];
		}
		boolean[] linked = new boolean[bones.length];
		for (int i = 0; i < bones.length; i++)
		{
			link(i, bones, bind, posed, linked);
		}
		double[][][] movement = new double[bones.length][][];
		for (int i = 0; i < bones.length; i++)
		{
			movement[i] = multiply(posed[i], invert(bind[i]));
		}
		skin(model, movement);
	}

	private static Bone[] readBones(byte[] skeleton)
	{
		ByteBuffer in = ByteBuffer.wrap(skeleton);
		// The classic frame skeleton comes first and is skipped.
		int groups = in.get() & 0xff;
		in.position(in.position() + groups);
		int labels = 0;
		for (int i = 0; i < groups; i++)
		{
			labels += in.get() & 0xff;
		}
		in.position(in.position() + labels);

		Bone[] bones = new Bone[in.getShort() & 0xffff];
		int poses = in.get() & 0xff;
		for (int i = 0; i < bones.length; i++)
		{
			int parent = in.getShort();
			double[][][] restByPose = new double[poses][4][4];
			for (double[][] rest : restByPose)
			{
				for (int column = 0; column < 4; column++)
				{
					for (int row = 0; row < 4; row++)
					{
						rest[row][column] = in.getFloat();
					}
				}
				in.position(in.position() + UNUSED_BYTES_PER_POSE);
			}
			bones[i] = new Bone(parent, restByPose);
		}
		requireEnd(in);
		return bones;
	}

	/** Curve values at {@code tick} by bone; NaN where a bone has no curve for a value. */
	private static Map<Integer, double[]> readBoneCurves(ByteBuffer in, int tick)
	{
		Map<Integer, double[]> byBone = new HashMap<>();
		int curves = in.getShort() & 0xffff;
		for (int curve = 0; curve < curves; curve++)
		{
			int transform = in.get() & 0xff;
			int bone = readSignedSmart(in);
			int slot = (in.get() & 0xff) - 1;
			int points = in.getShort() & 0xffff;
			in.position(in.position() + 4);
			List<float[]> keys = new ArrayList<>(points);
			for (int point = 0; point < points; point++)
			{
				float[] key = {in.getShort(), in.getFloat()};
				in.position(in.position() + 16);
				keys.add(key);
			}
			if (transform == BONE_TRANSFORM && slot >= 0 && slot < CURVES_PER_BONE && !keys.isEmpty())
			{
				byBone.computeIfAbsent(bone, id ->
				{
					double[] values = new double[CURVES_PER_BONE];
					Arrays.fill(values, Double.NaN);
					return values;
				})[slot] = valueAt(keys, tick);
			}
		}
		return byBone;
	}

	private static int readSignedSmart(ByteBuffer in)
	{
		return (in.get(in.position()) & 0xff) < 128 ? (in.get() & 0xff) - 64 : (in.getShort() & 0xffff) - 49152;
	}

	// shortcut: straight lines between keys, ignoring the curve tangents. Every NPC is drawn on a key itself, so
	// this needs the real curve maths only for animated images.
	private static double valueAt(List<float[]> keys, int tick)
	{
		float[] previous = keys.get(0);
		for (float[] key : keys)
		{
			if (key[0] > tick)
			{
				return previous[0] >= tick ? previous[1]
					: previous[1] + (key[1] - previous[1]) * (tick - previous[0]) / (key[0] - previous[0]);
			}
			previous = key;
		}
		return previous[1];
	}

	/** Fills the values an animation leaves alone from the bone's rest matrix. */
	private static double[] withRestValues(double[] values, double[][] rest)
	{
		double[] scale = new double[3];
		double[][] rotation = new double[3][3];
		for (int row = 0; row < 3; row++)
		{
			scale[row] = Math.sqrt(rest[row][0] * rest[row][0] + rest[row][1] * rest[row][1]
				+ rest[row][2] * rest[row][2]);
			for (int column = 0; column < 3; column++)
			{
				rotation[row][column] = rest[row][column] / scale[row];
			}
		}
		double x = Math.asin(Math.max(-1, Math.min(1, -rotation[1][2])));
		boolean rightAngle = Math.abs(rotation[1][2]) > 0.99999;
		double y = rightAngle ? Math.atan2(-rotation[2][0], rotation[0][0])
			: Math.atan2(rotation[0][2], rotation[2][2]);
		double z = rightAngle ? 0 : Math.atan2(rotation[1][0], rotation[1][1]);

		double[] restValues = {x, y, z, rest[0][3], rest[1][3], rest[2][3], scale[0], scale[1], scale[2]};
		for (int i = 0; i < CURVES_PER_BONE; i++)
		{
			if (Double.isNaN(values[i]))
			{
				values[i] = restValues[i];
			}
		}
		return values;
	}

	/** Translation * scale * rotation about y, x and z, with z turning the vertex first. */
	private static double[][] compose(double[] values)
	{
		double[][] matrix = multiply(multiply(rotation(1, values[1]), rotation(0, values[0])), rotation(2, values[2]));
		for (int row = 0; row < 3; row++)
		{
			for (int column = 0; column < 3; column++)
			{
				matrix[row][column] *= values[6 + row];
			}
			matrix[row][3] = values[3 + row];
		}
		return matrix;
	}

	private static double[][] rotation(int axis, double angle)
	{
		double[][] matrix = identity();
		int first = (axis + 1) % 3;
		int second = (axis + 2) % 3;
		matrix[first][first] = Math.cos(angle);
		matrix[second][second] = Math.cos(angle);
		matrix[first][second] = -Math.sin(angle);
		matrix[second][first] = Math.sin(angle);
		return matrix;
	}

	/** Turns parent-relative matrices into model ones; a parent may be listed after its child. */
	private static void link(int bone, Bone[] bones, double[][][] bind, double[][][] posed, boolean[] linked)
	{
		if (linked[bone])
		{
			return;
		}
		linked[bone] = true;
		int parent = bones[bone].parent;
		if (parent >= 0)
		{
			link(parent, bones, bind, posed, linked);
			bind[bone] = multiply(bind[parent], bind[bone]);
			posed[bone] = multiply(posed[parent], posed[bone]);
		}
	}

	private static void skin(ModelDefinition model, double[][][] movement)
	{
		for (int vertex = 0; vertex < model.vertexCount; vertex++)
		{
			int[] bones = model.animayaGroups[vertex];
			if (bones == null || bones.length == 0)
			{
				continue;
			}
			double[][] blend = new double[3][4];
			for (int i = 0; i < bones.length; i++)
			{
				if (bones[i] >= movement.length)
				{
					continue;
				}
				double weight = (model.animayaScales[vertex][i] & 0xff) / 255.0;
				for (int row = 0; row < 3; row++)
				{
					for (int column = 0; column < 4; column++)
					{
						blend[row][column] += movement[bones[i]][row][column] * weight;
					}
				}
			}
			// The skeleton's y and z axes point the opposite way to the model's.
			double[] point = {model.vertexX[vertex], -model.vertexY[vertex], -model.vertexZ[vertex], 1};
			double[] moved = new double[3];
			for (int row = 0; row < 3; row++)
			{
				for (int column = 0; column < 4; column++)
				{
					moved[row] += blend[row][column] * point[column];
				}
			}
			model.vertexX[vertex] = (int) Math.round(moved[0]);
			model.vertexY[vertex] = (int) -Math.round(moved[1]);
			model.vertexZ[vertex] = (int) -Math.round(moved[2]);
		}
	}

	private static double[][] identity()
	{
		return new double[][]{{1, 0, 0, 0}, {0, 1, 0, 0}, {0, 0, 1, 0}, {0, 0, 0, 1}};
	}

	private static double[][] multiply(double[][] left, double[][] right)
	{
		double[][] product = new double[4][4];
		for (int row = 0; row < 4; row++)
		{
			for (int column = 0; column < 4; column++)
			{
				for (int i = 0; i < 4; i++)
				{
					product[row][column] += left[row][i] * right[i][column];
				}
			}
		}
		return product;
	}

	private static double[][] invert(double[][] matrix)
	{
		double[][] work = new double[4][];
		double[][] inverse = identity();
		for (int row = 0; row < 4; row++)
		{
			work[row] = matrix[row].clone();
		}
		for (int column = 0; column < 4; column++)
		{
			int pivot = column;
			for (int row = column + 1; row < 4; row++)
			{
				if (Math.abs(work[row][column]) > Math.abs(work[pivot][column]))
				{
					pivot = row;
				}
			}
			swap(work, column, pivot);
			swap(inverse, column, pivot);
			double divisor = work[column][column];
			for (int i = 0; i < 4; i++)
			{
				work[column][i] /= divisor;
				inverse[column][i] /= divisor;
			}
			for (int row = 0; row < 4; row++)
			{
				double factor = work[row][column];
				for (int i = 0; row != column && i < 4; i++)
				{
					work[row][i] -= factor * work[column][i];
					inverse[row][i] -= factor * inverse[column][i];
				}
			}
		}
		return inverse;
	}

	private static void swap(double[][] rows, int first, int second)
	{
		double[] row = rows[first];
		rows[first] = rows[second];
		rows[second] = row;
	}

	private static void requireEnd(ByteBuffer in)
	{
		if (in.hasRemaining())
		{
			throw new IllegalStateException(in.remaining() + " bytes left unread");
		}
	}
}
